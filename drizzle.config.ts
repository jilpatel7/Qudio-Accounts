import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.DATABASE_URL)
  throw new Error(
    "Set DATABASE_URL before generating or applying database migrations.",
  );

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "./src/server/db/schema.ts",
    "./src/server/db/firm-schema.ts",
    "./src/server/db/client-schema.ts",
    "./src/server/db/operations-schema.ts",
    "./src/server/db/document-schema.ts",
    "./src/server/db/access-schema.ts",
    "./src/server/db/queue-schema.ts",
    "./src/server/db/compliance-schema.ts",
    "./src/server/db/settings-schema.ts",
    "./src/server/db/billing-schema.ts",
    "./src/server/db/automation-schema.ts",
    "./src/server/db/portal-schema.ts",
    "./src/server/db/onboarding-schema.ts",
  ],
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL },
});
