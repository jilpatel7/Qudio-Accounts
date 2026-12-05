import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");
const url = new URL(connectionString);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname !== "/qudio_development"
) {
  throw new Error(
    "This development migration command only accepts the local qudio_development database. Configure a reviewed deployment migration process for other environments.",
  );
}
const pool = new pg.Pool({
  connectionString,
  connectionTimeoutMillis: 5000,
  max: 1,
});
try {
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  console.log("Reviewed development migrations applied successfully.");
} catch {
  console.error(
    "Database migration failed. Check database availability and the reviewed migration files. Connection credentials have not been printed.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
