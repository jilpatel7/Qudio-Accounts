import type { BetterAuthOptions } from "better-auth";
import { organization, twoFactor } from "better-auth/plugins";

export const authPolicy = {
  appName: "Qudio Accounts",
  user: {
    additionalFields: {
      mfaEstablishedAt: {
        type: "date",
        required: false,
        input: false,
        returned: false,
      },
      mfaVersion: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
    },
  },
  plugins: [
    // Database invariants supplement the library's per-request checks.
    organization({ allowUserToCreateOrganization: false }),
    twoFactor({
      issuer: "Qudio Accounts",
      skipVerificationOnEnable: false,
      accountLockout: {
        enabled: true,
        maxFailedAttempts: 10,
        durationSeconds: 900,
      },
    }),
    {
      id: "qudio-membership-invariants",
      schema: {
        member: {
          fields: {},
          indexes: [{ fields: ["organizationId", "userId"], unique: true }],
        },
        twoFactor: {
          fields: {},
          indexes: [{ fields: ["userId"], unique: true }],
        },
      },
    },
  ],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: 15,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
  },
  session: {
    additionalFields: {
      passwordVerifiedAt: {
        type: "date",
        required: false,
        input: false,
        returned: false,
      },
      mfaVersion: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      mfaVerifiedAt: {
        type: "date",
        required: false,
        input: false,
        returned: false,
      },
    },
    expiresIn: 60 * 60 * 24,
    updateAge: 60 * 60,
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-up/email": { window: 60, max: 5 },
      "/sign-in/email": { window: 60, max: 8 },
      "/request-password-reset": { window: 60, max: 3 },
      "/send-verification-email": { window: 60, max: 3 },
      "/two-factor/verify-totp": { window: 60, max: 8 },
      "/two-factor/verify-backup-code": { window: 60, max: 6 },
      "/two-factor/enable": { window: 60, max: 5 },
      "/two-factor/disable": { window: 60, max: 3 },
      "/two-factor/generate-backup-codes": { window: 60, max: 3 },
    },
  },
} satisfies BetterAuthOptions;
