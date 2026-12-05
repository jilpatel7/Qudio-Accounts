import "server-only";
import { APIError } from "better-auth/api";
import { getAuth } from "./index";
import {
  AccessError,
  accountSecurity,
  requireFreshMfaSession,
} from "../access";

export const authResponsePaths = new Set([
  "/sign-in/email",
  "/two-factor/disable",
  "/two-factor/verify-totp",
  "/two-factor/verify-backup-code",
]);
const managementPaths = new Set([
  "/two-factor/disable",
  "/two-factor/get-totp-uri",
  "/two-factor/generate-backup-codes",
]);

// This runs against Better Auth's matched path, including decoded URL segments.
export async function enforceAuthAccess(path: string, headers: Headers) {
  try {
    if (path.startsWith("/organization/"))
      throw new AccessError(
        403,
        "FIRM_ENDPOINT_REQUIRED",
        "Use the firm workspace for this operation.",
      );
    if (managementPaths.has(path)) {
      const account = await requireFreshMfaSession(headers);
      if (path === "/two-factor/disable") {
        const state = await accountSecurity(account);
        return {
          userId: account.user.id,
          verifiedAt: state.verifiedAt!.getTime(),
        };
      }
    }
    if (path === "/two-factor/enable") {
      throw new AccessError(
        403,
        "USE_SECURITY_SETUP",
        "Use account security to set up your authenticator.",
      );
    }
    if (
      path === "/two-factor/verify-totp" ||
      path === "/two-factor/verify-backup-code"
    ) {
      const account = await getAuth().api.getSession({ headers });
      // Existing MFA users must enter through the library's pending sign-in challenge and lockout.
      if (account?.user.twoFactorEnabled)
        throw new AccessError(
          403,
          "FRESH_CHALLENGE_REQUIRED",
          "Sign in again to verify your authenticator.",
        );
      if (account) {
        const state = await accountSecurity(account);
        if (
          !state.previouslyEstablished &&
          (!state.passwordVerifiedAt ||
            Date.now() - state.passwordVerifiedAt.getTime() >= 10 * 60_000)
        )
          throw new AccessError(
            403,
            "RECENT_PASSWORD_REQUIRED",
            "Sign in again before confirming your authenticator.",
          );
        if (state.previouslyEstablished && !state.managementVerified)
          throw new AccessError(
            403,
            "SECURITY_SETUP_SESSION_REQUIRED",
            "Continue security setup in the browser where you started it.",
          );
      }
    }
  } catch (error) {
    if (error instanceof AccessError)
      throw new APIError(error.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", {
        code: error.code,
        message: error.message,
      });
    throw error;
  }
}
