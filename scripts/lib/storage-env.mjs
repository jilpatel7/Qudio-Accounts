import { mkdirSync, existsSync, lstatSync, writeFileSync } from "node:fs";
import path from "node:path";
export function prepareStorageIdentity(root, values) {
  if (!/^[a-z0-9][a-z0-9-]{2,61}[a-z0-9]$/.test(values.S3_BUCKET))
    throw new Error("The local S3 bucket name is invalid.");
  const directory = path.join(root, ".openai", "local");
  mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "s3-identities.json");
  if (existsSync(file) && lstatSync(file).isSymbolicLink())
    throw new Error(
      "Refusing to write storage credentials through a symbolic link.",
    );
  const config = {
    defaultEffect: "Deny",
    identities: [
      {
        name: "qudio-local-setup",
        credentials: [
          {
            accessKey: values.S3_ROOT_ACCESS_KEY_ID,
            secretKey: values.S3_ROOT_SECRET_ACCESS_KEY,
          },
        ],
        actions: ["Admin", "Read", "Write", "List", "Tagging"],
      },
      {
        name: "qudio-application",
        credentials: [
          {
            accessKey: values.S3_ACCESS_KEY_ID,
            secretKey: values.S3_SECRET_ACCESS_KEY,
          },
        ],
        actions: [
          `Read:${values.S3_BUCKET}`,
          `Write:${values.S3_BUCKET}`,
          `List:${values.S3_BUCKET}`,
        ],
      },
    ],
  };
  writeFileSync(file, JSON.stringify(config, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
}
