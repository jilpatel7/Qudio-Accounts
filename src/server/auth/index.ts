import "server-only";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { enforceAuthAccess, authResponsePaths } from "./access-hook";
import { after } from "next/server";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { authPolicy } from "./policy";
import { getDatabase } from "../db";
import { getServerConfig } from "../config";
import { sendAuthEmail } from "../mail";
import * as schema from "../db/schema";

function createAuth() {
  const config = getServerConfig();
  return betterAuth({
    ...authPolicy,
    baseURL: config.authOrigin,
    secret: config.secret,
    trustedOrigins: [config.authOrigin],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const replacementProof = await enforceAuthAccess(
          ctx.path,
          new Headers(ctx.headers),
        );
        if (replacementProof)
          ctx.setHeader(
            "x-qudio-mfa-replacement-proof",
            JSON.stringify(replacementProof),
          );
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (authResponsePaths.has(ctx.path))
          ctx.setHeader("x-qudio-auth-operation", ctx.path);
      }),
    },
    database: drizzleAdapter(getDatabase(), {
      provider: "pg",
      schema,
      transaction: true,
    }),
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const name = user.name.trim();
            if (!name || name.length > 100)
              throw new APIError("BAD_REQUEST", {
                message: "Enter a name between 1 and 100 characters.",
              });
            return { data: { ...user, name } };
          },
        },
      },
    },
    emailAndPassword: {
      ...authPolicy.emailAndPassword,
      sendResetPassword: async ({ user, url }) => {
        after(() => sendAuthEmail(user.email, "reset", url));
      },
    },
    emailVerification: {
      ...authPolicy.emailVerification,
      sendVerificationEmail: async ({ user, url }) => {
        after(() => sendAuthEmail(user.email, "verification", url));
      },
    },
    advanced: {
      cookiePrefix: "qudio",
      useSecureCookies: config.production,
      ipAddress: {
        ipAddressHeaders:
          config.production && config.clientIPHeader
            ? [config.clientIPHeader]
            : ["x-qudio-local-client"],
      },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return (instance ??= createAuth());
}
