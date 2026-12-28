import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const hostname = process.argv[2];
if (!hostname || hostname.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(hostname)) {
  throw new Error("Usage: node deploy/aws/configure.mjs YOUR.TEST.HOSTNAME (no https:// or path)");
}
const destination = new URL(".env", import.meta.url);
let template = readFileSync(new URL(".env.example", import.meta.url), "utf8");
for (const key of ["POSTGRES_PASSWORD", "QUDIO_DATABASE_PASSWORD", "BETTER_AUTH_SECRET"]) {
  template = template.replace(new RegExp(`^${key}=$`, "m"), `${key}=${randomBytes(32).toString("hex")}`);
}
template = template.replace(/^APP_HOSTNAME=$/m, `APP_HOSTNAME=${hostname}`);
// Refuse to rotate credentials for an existing database volume.
writeFileSync(destination, template, { flag: "wx", mode: 0o600 });
console.log("Created deploy/aws/.env with new secrets. Fill in SMTP and S3 settings on the server; do not share the file.");
