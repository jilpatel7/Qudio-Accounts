import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  lstatSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { parseEnv } from "node:util";

export function ensureLocalEnv(filename) {
  if (existsSync(filename) && lstatSync(filename).isSymbolicLink()) {
    throw new Error(
      "Refusing to write local credentials through a symbolic link.",
    );
  }
  const contents = existsSync(filename) ? readFileSync(filename, "utf8") : "";
  const values = parseEnv(contents);
  const additions = {};
  function fill(name, create) {
    if (values[name]?.trim()) return;
    // Append generated values after any blank template assignments.
    values[name] = additions[name] = create();
  }
  fill("POSTGRES_PASSWORD", () => randomBytes(24).toString("hex"));
  fill("QUDIO_DATABASE_PASSWORD", () => randomBytes(24).toString("hex"));
  if (!/^[a-zA-Z0-9]{24,}$/.test(values.QUDIO_DATABASE_PASSWORD)) {
    throw new Error(
      "The Docker application password must be at least 24 letters or digits. Existing settings were not changed.",
    );
  }
  fill(
    "DATABASE_URL",
    () =>
      `postgresql://qudio_app:${values.QUDIO_DATABASE_PASSWORD}@127.0.0.1:5434/qudio_development`,
  );
  fill("BETTER_AUTH_SECRET", () => randomBytes(32).toString("hex"));
  fill("BETTER_AUTH_URL", () => "http://localhost:3000");
  fill("SMTP_HOST", () => "127.0.0.1");
  fill("SMTP_PORT", () => "1025");
  fill("SMTP_SECURE", () => "false");
  fill("SMTP_FROM", () => "Qudio Accounts <hello@qudio.local>");

  fill("S3_ENDPOINT", () => "http://127.0.0.1:9000");
  fill("S3_REGION", () => "us-east-1");
  fill("S3_BUCKET", () => "qudio-documents");
  fill("S3_FORCE_PATH_STYLE", () => "true");
  fill("S3_ACCESS_KEY_ID", () => "qudio" + randomBytes(8).toString("hex"));
  fill("S3_SECRET_ACCESS_KEY", () => randomBytes(32).toString("hex"));
  fill(
    "S3_ROOT_ACCESS_KEY_ID",
    () => "localroot" + randomBytes(8).toString("hex"),
  );
  fill("S3_ROOT_SECRET_ACCESS_KEY", () => randomBytes(32).toString("hex"));

  const keys = Object.keys(additions);
  if (keys.length) {
    const lines = Object.entries(additions).map(
      ([name, value]) => `${name}=${JSON.stringify(value)}`,
    );
    const appended = `${contents && !contents.endsWith("\n") ? "\n" : ""}\n# Qudio local development\n${lines.join("\n")}\n`;
    if (existsSync(filename))
      appendFileSync(filename, appended, { encoding: "utf8", mode: 0o600 });
    else
      writeFileSync(filename, appended, {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx",
      });
  }
  return { values, generatedKeys: keys };
}
