import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { getServerConfig } from "../config";

const databaseGlobal = globalThis as typeof globalThis & { qudioPool?: Pool };

export function getDatabase() {
  const config = getServerConfig();
  const pool =
    databaseGlobal.qudioPool ??
    new Pool({
      connectionString: config.databaseURL,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    });
  databaseGlobal.qudioPool = pool;
  return drizzle(pool, { schema });
}
