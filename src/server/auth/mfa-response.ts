import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import { getAuth } from "./index";
import { getDatabase } from "../db";
import { session, user, twoFactor } from "../db/schema";

function responseSessionHeaders(request: Request, response: Response) {
  const cookies = new Map<string, string>();
  for (const pair of (request.headers.get("cookie") ?? "").split(";")) {
    const split = pair.indexOf("=");
    if (split > 0)
      cookies.set(pair.slice(0, split).trim(), pair.slice(split + 1).trim());
  }
  for (const value of response.headers.getSetCookie()) {
    const pair = value.split(";")[0];
    const split = pair.indexOf("=");
    if (split <= 0) continue;
    const key = pair.slice(0, split),
      cookie = pair.slice(split + 1);
    if (!cookie || /max-age=0/i.test(value)) cookies.delete(key);
    else cookies.set(key, cookie);
  }
  const headers = new Headers(request.headers);
  headers.set(
    "cookie",
    [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
  );
  return headers;
}

export async function recordPasswordVerification(
  request: Request,
  response: Response,
) {
  const account = await getAuth().api.getSession({
    headers: responseSessionHeaders(request, response),
  });
  // A pending MFA challenge deliberately has no authenticated session yet.
  if (!account) return;
  await getDatabase()
    .update(session)
    .set({ passwordVerifiedAt: new Date() })
    .where(
      and(
        eq(session.id, account.session.id),
        eq(session.userId, account.user.id),
        gt(session.expiresAt, new Date()),
      ),
    );
}

export async function recordMfaVerification(
  request: Request,
  response: Response,
) {
  // Read the actual rotated/signed session cookie, not a token supplied in the request body.
  const account = await getAuth().api.getSession({
    headers: responseSessionHeaders(request, response),
  });
  if (!account) return false;
  const db = getDatabase();
  const [factor] = await db
    .select({
      verified: twoFactor.verified,
      enabled: user.twoFactorEnabled,
      version: user.mfaVersion,
    })
    .from(user)
    .innerJoin(twoFactor, eq(user.id, twoFactor.userId))
    .where(eq(user.id, account.user.id))
    .limit(1);
  if (factor?.enabled !== true || factor.verified !== true || !factor.version)
    return false;
  await db
    .update(user)
    .set({
      mfaEstablishedAt: sql`coalesce(${user.mfaEstablishedAt}, ${new Date()})`,
    })
    .where(eq(user.id, account.user.id));
  const updated = await db
    .update(session)
    .set({ mfaVerifiedAt: new Date(), mfaVersion: factor.version })
    .where(
      and(
        eq(session.id, account.session.id),
        eq(session.userId, account.user.id),
        gt(session.expiresAt, new Date()),
      ),
    )
    .returning({ id: session.id });
  return updated.length === 1;
}

export async function rotateMfaEnrollment(
  request: Request,
  response: Response,
  revokeOtherSessions = false,
) {
  const account = await getAuth().api.getSession({
    headers: responseSessionHeaders(request, response),
  });
  if (!account) throw new Error("MFA enrollment session is unavailable.");
  let replacementVerifiedAt: Date | undefined;
  if (revokeOtherSessions) {
    // The authoritative before hook captured this before the library replaced the session.
    const proof = JSON.parse(
      response.headers.get("x-qudio-mfa-replacement-proof") ?? "null",
    );
    if (
      !proof ||
      proof.userId !== account.user.id ||
      typeof proof.verifiedAt !== "number" ||
      !Number.isFinite(proof.verifiedAt) ||
      Date.now() - proof.verifiedAt > 10 * 60 * 1000
    )
      throw new Error("The replacement authorization is unavailable.");
    replacementVerifiedAt = new Date(proof.verifiedAt);
  }
  await getDatabase().transaction(async (tx) => {
    const version = randomUUID();
    await tx
      .update(user)
      .set({ mfaVersion: version })
      .where(eq(user.id, account.user.id));
    // Retain the authorized browser's proof while it completes authenticator replacement.
    await tx
      .update(session)
      .set({
        mfaVersion: version,
        ...(replacementVerifiedAt
          ? { mfaVerifiedAt: replacementVerifiedAt }
          : {}),
      })
      .where(eq(session.id, account.session.id));
    if (revokeOtherSessions)
      await tx
        .delete(session)
        .where(
          and(
            eq(session.userId, account.user.id),
            ne(session.id, account.session.id),
          ),
        );
  });
}
