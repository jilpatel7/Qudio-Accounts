import pg from "pg";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
process.loadEnvFile(".env.local");
const database = new URL(process.env.DATABASE_URL),
  storage = new URL(process.env.S3_ENDPOINT);
if (
  !["localhost", "127.0.0.1"].includes(database.hostname) ||
  database.pathname !== "/qudio_development" ||
  !["localhost", "127.0.0.1"].includes(storage.hostname)
)
  throw new Error("Cleanup is limited to Qudio's local development services.");
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const s3 = new S3Client({
  endpoint: storage.href,
  region: process.env.S3_REGION,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
});
const firmIndex = process.argv.indexOf("--firm"),
  firmId = firmIndex < 0 ? null : process.argv[firmIndex + 1];
if (firmIndex >= 0 && (!firmId || !/^[a-zA-Z0-9-]{1,100}$/.test(firmId)))
  throw new Error("Provide a valid firm ID after --firm.");
let removed = 0,
  failed = 0;
try {
  await db.connect();
  // Upload requests time out after 60 seconds. An hour avoids racing active writes.
  const { rows } = await db.query(
    "UPDATE document_upload SET state='cleanup' WHERE id IN (SELECT id FROM document_upload WHERE (state='cleanup' OR (state='pending' AND created_at < now() - interval '1 hour')) AND ($1::text IS NULL OR firm_id=$1) ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED) AND state IN ('pending','cleanup') RETURNING id,storage_key",
    [firmId],
  );
  for (const row of rows) {
    try {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: process.env.S3_BUCKET,
          Key: row.storage_key,
        }),
        { abortSignal: AbortSignal.timeout(15000) },
      );
      await db.query(
        "UPDATE document_upload SET state='deleted' WHERE id=$1 AND state='cleanup'",
        [row.id],
      );
      removed++;
    } catch {
      failed++;
    }
  }
  console.log(
    `Unpublished upload cleanup: ${removed} removed, ${failed} retained for retry. Published files were excluded.`,
  );
  if (failed) process.exitCode = 1;
} catch {
  console.error(
    "Cleanup could not finish. Verify the local database and storage services.",
  );
  process.exitCode = 1;
} finally {
  await db.end();
  s3.destroy();
}
