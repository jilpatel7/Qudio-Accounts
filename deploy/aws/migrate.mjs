import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

// Separate from the existing development-only migration command.
const target = new URL(process.env.DATABASE_URL || "postgresql://invalid/invalid");
if (
  !["postgres:", "postgresql:"].includes(target.protocol) ||
  target.hostname !== "postgres" ||
  target.pathname !== "/qudio_testing" ||
  target.username !== "qudio_app"
) {
  throw new Error("AWS test migrations require the Compose qudio_testing database and qudio_app role.");
}
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
try {
  await client.connect();
  await client.query("SELECT pg_advisory_lock(72115, 1)");
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("AWS test database migrations applied.");
} catch {
  console.error("AWS test migrations failed. Verify configuration and reviewed migrations; credentials are not logged.");
  process.exitCode = 1;
} finally {
  // Closing this connection also releases the migration advisory lock.
  await client.end();
}
