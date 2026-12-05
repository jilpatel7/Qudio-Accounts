import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import {
  generateRandomString,
  symmetricDecrypt,
  symmetricEncrypt,
} from "better-auth/crypto";
import { createOTP } from "@better-auth/utils/otp";
import { getAuth } from "./index";
import { getDatabase } from "../db";
import { session, user, twoFactor, rateLimit } from "../db/schema";
import { AccessError, requireAccount } from "../access";

// First enrollment consumes a recent password sign-in, not an arbitrary authenticated session.
// Authenticator replacement instead uses the existing factor's recently verified setup session.
export async function beginAuthenticatorEnrollment(headers: Headers) {
  const account = await requireAccount(headers);
  const auth = await getAuth().$context;
  const now = Date.now();
  const recent = (date: Date | null) =>
    date !== null && date.getTime() > now - 10 * 60_000;
  return getDatabase().transaction(async (tx) => {
    await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, account.user.id))
      .for("update");
    const [state] = await tx
      .select({
        enabled: user.twoFactorEnabled,
        established: user.mfaEstablishedAt,
        version: user.mfaVersion,
        sessionVersion: session.mfaVersion,
        mfaVerifiedAt: session.mfaVerifiedAt,
        passwordVerifiedAt: session.passwordVerifiedAt,
        factorId: twoFactor.id,
        factorVerified: twoFactor.verified,
        secret: twoFactor.secret,
        backupCodes: twoFactor.backupCodes,
      })
      .from(session)
      .innerJoin(user, eq(user.id, session.userId))
      .leftJoin(twoFactor, eq(twoFactor.userId, user.id))
      .where(
        and(
          eq(session.id, account.session.id),
          eq(session.userId, account.user.id),
          gt(session.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (!state)
      throw new AccessError(
        401,
        "SIGN_IN_REQUIRED",
        "Sign in again to continue.",
        "/login",
      );
    if (state.enabled || state.factorVerified)
      throw new AccessError(
        403,
        "MFA_ALREADY_ENABLED",
        "Your authenticator is already set up.",
        "/app",
      );
    if (state.established) {
      if (
        !state.version ||
        state.sessionVersion !== state.version ||
        !recent(state.mfaVerifiedAt)
      )
        throw new AccessError(
          403,
          "SECURITY_SETUP_SESSION_REQUIRED",
          "Continue replacement in the browser where you started it. If that browser is unavailable, contact support.",
        );
    } else if (!recent(state.passwordVerifiedAt)) {
      throw new AccessError(
        403,
        "RECENT_PASSWORD_REQUIRED",
        "Sign in again before setting up your authenticator.",
        "/login?security=required",
      );
    }
    const [limit] = await tx
      .insert(rateLimit)
      .values({
        id: randomUUID(),
        key: `qudio:enrollment:${account.user.id}`,
        count: 1,
        lastRequest: now,
      })
      .onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          count: sql`case when ${rateLimit.lastRequest} <= ${now - 60_000} then 1 else ${rateLimit.count} + 1 end`,
          lastRequest: sql`case when ${rateLimit.lastRequest} <= ${now - 60_000} then ${now} else ${rateLimit.lastRequest} end`,
        },
      })
      .returning({ count: rateLimit.count });
    if (limit.count > 5)
      throw new AccessError(
        429,
        "TOO_MANY_ATTEMPTS",
        "Please wait a minute before trying again.",
      );

    // Reuse only an unverified enrollment, so retries/refreshes cannot invalidate a QR already being scanned.
    let secret: string;
    let backupCodes: string[];
    if (state.factorId && state.secret && state.backupCodes && state.version) {
      secret = await symmetricDecrypt({
        key: auth.secretConfig,
        data: state.secret,
      });
      backupCodes = JSON.parse(
        await symmetricDecrypt({
          key: auth.secretConfig,
          data: state.backupCodes,
        }),
      );
    } else {
      secret = generateRandomString(32);
      backupCodes = Array.from({ length: 10 }, () => {
        const value = generateRandomString(10, "a-z", "0-9", "A-Z");
        return `${value.slice(0, 5)}-${value.slice(5)}`;
      });
      // Use the authentication library's encryption and OTP format; its verifier and recovery flow stay authoritative.
      const factor = {
        verified: false,
        secret: await symmetricEncrypt({
          key: auth.secretConfig,
          data: secret,
        }),
        backupCodes: await symmetricEncrypt({
          key: auth.secretConfig,
          data: JSON.stringify(backupCodes),
        }),
      };
      if (state.factorId)
        await tx
          .update(twoFactor)
          .set(factor)
          .where(eq(twoFactor.id, state.factorId));
      else
        await tx
          .insert(twoFactor)
          .values({ id: randomUUID(), userId: account.user.id, ...factor });
      const version = randomUUID();
      await tx
        .update(user)
        .set({ mfaVersion: version })
        .where(eq(user.id, account.user.id));
      await tx
        .update(session)
        .set({ mfaVersion: version })
        .where(eq(session.id, account.session.id));
    }
    return {
      totpURI: createOTP(secret).url("Qudio Accounts", account.user.email),
      backupCodes,
    };
  });
}
