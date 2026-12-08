import "server-only";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
let client: S3Client | undefined;
function settings() {
  const endpoint = new URL(process.env.S3_ENDPOINT ?? "");
  if (
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    (endpoint.protocol !== "https:" &&
      !(
        process.env.NODE_ENV !== "production" &&
        endpoint.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)
      ))
  )
    throw new Error(
      "Private storage requires HTTPS, or local HTTP in development.",
    );
  const bucket = process.env.S3_BUCKET,
    accessKeyId = process.env.S3_ACCESS_KEY_ID,
    secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey)
    throw new Error("Configure private document storage.");
  client ??= new S3Client({
    endpoint: endpoint.href,
    region: process.env.S3_REGION || "us-east-1",
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    maxAttempts: 2,
  });
  return { client, bucket };
}
export async function putPrivateFile(
  key: string,
  bytes: Uint8Array,
  contentType: string,
) {
  const { client, bucket } = settings();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }),
    { abortSignal: AbortSignal.timeout(60_000) },
  );
}
export async function getPrivateFile(key: string) {
  const { client, bucket } = settings();
  return client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), {
    abortSignal: AbortSignal.timeout(60_000),
  });
}
export async function deletePrivateFile(key: string) {
  const { client, bucket } = settings();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), {
    abortSignal: AbortSignal.timeout(60_000),
  });
}
