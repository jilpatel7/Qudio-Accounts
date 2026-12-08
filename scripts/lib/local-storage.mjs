import { randomUUID } from "node:crypto";
import {
  S3Client,
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
export async function checkLocalStorage(values, initialize = false) {
  const endpoint = new URL(values.S3_ENDPOINT);
  if (!["127.0.0.1", "localhost"].includes(endpoint.hostname))
    throw new Error("Local storage setup requires a loopback endpoint.");
  const options = {
    endpoint: endpoint.origin,
    region: values.S3_REGION,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
  };
  const app = new S3Client({
    ...options,
    credentials: {
      accessKeyId: values.S3_ACCESS_KEY_ID,
      secretAccessKey: values.S3_SECRET_ACCESS_KEY,
    },
  });
  const root = new S3Client({
    ...options,
    credentials: {
      accessKeyId: values.S3_ROOT_ACCESS_KEY_ID,
      secretAccessKey: values.S3_ROOT_SECRET_ACCESS_KEY,
    },
  });
  const key = `development-checks/${randomUUID()}.txt`,
    body = "Qudio private storage check";
  let uploaded = false;
  try {
    if (initialize) {
      try {
        await root.send(new CreateBucketCommand({ Bucket: values.S3_BUCKET }));
      } catch (error) {
        if (
          !["BucketAlreadyOwnedByYou", "BucketAlreadyExists"].includes(
            error.name,
          )
        )
          throw error;
      }
    }
    await app.send(new HeadBucketCommand({ Bucket: values.S3_BUCKET }));
    await app.send(
      new PutObjectCommand({
        Bucket: values.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: "text/plain",
      }),
    );
    uploaded = true;
    const result = await app.send(
      new GetObjectCommand({ Bucket: values.S3_BUCKET, Key: key }),
    );
    if ((await result.Body.transformToString()) !== body)
      throw new Error("Storage round trip failed.");
    const anonymous = await fetch(
      `${endpoint.origin}/${values.S3_BUCKET}/${key}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (anonymous.status !== 403)
      throw new Error("Storage must reject anonymous reads.");
    let isolated = false;
    try {
      await app.send(
        new HeadBucketCommand({ Bucket: "qudio-forbidden-probe" }),
      );
    } catch (error) {
      isolated = error.$metadata?.httpStatusCode === 403;
    }
    if (!isolated)
      throw new Error("The storage account must be bucket-scoped.");
  } catch {
    throw new Error(
      "Private object storage checks failed. Check the storage container, identity configuration and bucket initialization. Credentials were not printed.",
    );
  } finally {
    if (uploaded)
      await app
        .send(new DeleteObjectCommand({ Bucket: values.S3_BUCKET, Key: key }))
        .catch(() => {});
    app.destroy();
    root.destroy();
  }
}
