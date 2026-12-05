import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { getAuth } from "./auth";
import { getDatabase } from "./db";
import { session as sessionTable, user, twoFactor } from "./db/schema";

export class AccessError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly destination?: string,
  ) {
    super(message);
  }
}

export async function requireAccount(headers: Headers) {
  const account = await getAuth().api.getSession({ headers });
  if (!account)
    throw new AccessError(
      401,
      "SIGN_IN_REQUIRED",
      "Sign in to continue.",
      "/login",
    );
  if (!account.user.emailVerified)
    throw new AccessError(
      403,
      "EMAIL_VERIFICATION_REQUIRED",
      "Verify your email to continue.",
      "/verify-email",
    );
  return account;
}

export async function accountSecurity(
  account: Awaited<ReturnType<typeof requireAccount>>,
) {
  const [state] = await getDatabase()
    .select({
      enabled: user.twoFactorEnabled,
      establishedAt: user.mfaEstablishedAt,
      passwordVerifiedAt: sessionTable.passwordVerifiedAt,
      verifiedAt: sessionTable.mfaVerifiedAt,
      sessionVersion: sessionTable.mfaVersion,
      enrollmentVersion: user.mfaVersion,
      factorVerified: twoFactor.verified,
    })
    .from(sessionTable)
    .innerJoin(user, eq(user.id, sessionTable.userId))
    .leftJoin(twoFactor, eq(twoFactor.userId, user.id))
    .where(
      and(
        eq(sessionTable.id, account.session.id),
        eq(sessionTable.userId, account.user.id),
        gt(sessionTable.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return {
    previouslyEstablished: !!state?.establishedAt,
    passwordVerifiedAt: state?.passwordVerifiedAt,
    verifiedAt: state?.verifiedAt,
    managementVerified:
      !!state?.verifiedAt &&
      !!state.enrollmentVersion &&
      state.sessionVersion === state.enrollmentVersion,
    enabled: state?.enabled === true && state.factorVerified === true,
    sessionVerified:
      !!state?.verifiedAt &&
      !!state.enrollmentVersion &&
      state.sessionVersion === state.enrollmentVersion &&
      state.enabled === true &&
      state.factorVerified === true,
  };
}

export async function requireMfaSession(headers: Headers) {
  const account = await requireAccount(headers);
  const state = await accountSecurity(account);
  if (!state.enabled)
    throw new AccessError(
      403,
      "MFA_SETUP_REQUIRED",
      "Set up your authenticator to access the firm workspace.",
      "/onboarding/security",
    );
  if (!state.sessionVerified)
    throw new AccessError(
      403,
      "MFA_VERIFICATION_REQUIRED",
      "Verify your authenticator code to continue.",
      "/login?security=required",
    );
  return account;
}

export async function requireFreshMfaSession(headers: Headers) {
  const account = await requireMfaSession(headers);
  const state = await accountSecurity(account);
  if (
    !state.verifiedAt ||
    Date.now() - state.verifiedAt.getTime() > 10 * 60 * 1000
  )
    throw new AccessError(
      403,
      "MFA_REAUTH_REQUIRED",
      "Sign in again before changing security settings.",
      "/login?security=required",
    );
  return account;
}

export function accessResponse(error: unknown) {
  if (error instanceof AccessError)
    return Response.json(
      {
        error: error.message,
        code: error.code,
        destination: error.destination,
      },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  return Response.json(
    { error: "We couldn’t complete the request. Please try again." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
