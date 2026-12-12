import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import pg from "pg";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import {
  createCookieJar,
  requestJSON,
  requestAuth,
  findEmailLink,
  followMailAuthLink,
} from "./auth-test-helpers.mjs";

process.loadEnvFile(".env.local");
const origin = new URL(process.env.BETTER_AUTH_URL).origin;
const database = new URL(process.env.DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(new URL(origin).hostname) ||
  !["localhost", "127.0.0.1"].includes(database.hostname) ||
  database.pathname !== "/qudio_development"
)
  throw Error("Portal checks require local development services.");
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const accounts = [],
  messages = new Set();
const api = (method, path, body, person, headers) =>
  requestJSON(origin, path, body, person?.cookies, headers, method);
async function ok(method, path, body, person) {
  const result = await api(method, path, body, person);
  assert.equal(
    result.response.status,
    200,
    `${method} ${path}: ${JSON.stringify(result.json)}`,
  );
  return result.json;
}
function identity() {
  const account = {
    email: `qudio-portal-test-${randomUUID()}@example.test`,
    password: `Portal test passphrase ${randomUUID()}`,
    cookies: createCookieJar(),
  };
  accounts.push(account);
  return account;
}
async function person(name, staff = false, account = identity()) {
  await ok("POST", "/api/auth/sign-up/email", {
    name,
    email: account.email,
    password: account.password,
    callbackURL: "/portal/login?verified=1",
  });
  await followMailAuthLink(
    origin,
    await findEmailLink({
      origin,
      email: account.email,
      subject: "Verify your Qudio Accounts email",
      messages,
    }),
  );
  await ok(
    "POST",
    "/api/auth/sign-in/email",
    { email: account.email, password: account.password },
    account,
  );
  account.id = (
    await requestAuth(origin, "get-session", undefined, account.cookies)
  ).json.user.id;
  if (staff) {
    const enrollment = await ok(
      "POST",
      "/api/security/enrollment",
      {},
      account,
    );
    const secret = base32.decode(
      new URL(enrollment.totpURI).searchParams.get("secret"),
    );
    await ok(
      "POST",
      "/api/auth/two-factor/verify-totp",
      { code: await createOTP(secret).totp() },
      account,
    );
  }
  return account;
}
const worker = (firmId) =>
  promisify(execFile)(
    process.execPath,
    [
      "--experimental-strip-types",
      "scripts/worker.mjs",
      "--once",
      "--firm",
      firmId,
    ],
    { timeout: 45000, env: process.env },
  );
async function upload(
  path,
  account,
  {
    requestId,
    documentId,
    expectedVersion,
    key = randomUUID(),
    contents = "%PDF-1.7\nPortal fixture",
    name = "statement.pdf",
  } = {},
) {
  const form = new FormData();
  form.set("file", new File([contents], name));
  form.set("requestKey", key);
  if (requestId) {
    form.set("requestId", requestId);
    form.set("kind", "support");
  } else form.set("kind", "deliverable");
  if (documentId) form.set("documentId", documentId);
  if (expectedVersion !== undefined)
    form.set("expectedVersion", String(expectedVersion));
  const response = await fetch(origin + path, {
    method: "POST",
    headers: { Origin: origin, Cookie: account.cookies.header() },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  return { response, json: await response.json() };
}
async function page(path, account) {
  const response = await fetch(origin + path, {
    headers: { Cookie: account.cookies.header() },
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
  });
  return { response, html: await response.text() };
}

export async function cleanup() {
  try {
    const emails = accounts.map((a) => a.email),
      ids = (
        await db.query('select id from "user" where email=any($1::text[])', [
          emails,
        ])
      ).rows.map((r) => r.id);
    const keys = (
      await db.query(
        "select storage_key from document_upload where uploaded_by=any($1::text[])",
        [ids],
      )
    ).rows;
    const s3 = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
    });
    for (const row of keys)
      await s3.send(
        new DeleteObjectCommand({
          Bucket: process.env.S3_BUCKET,
          Key: row.storage_key,
        }),
      );
    s3.destroy();
    await db.query(
      "delete from organization where id in(select id from firm where created_by=any($1::text[]))",
      [ids],
    );
    await db.query("delete from verification where value=any($1::text[])", [
      ids,
    ]);
    await db.query(
      "delete from rate_limit where key like 'qudio:%' and exists(select 1 from unnest($1::text[]) as fixture(id) where rate_limit.key like '%'||fixture.id)",
      [ids],
    );
    await db.query(
      'delete from "user" where id=any($1::text[]) and email=any($2::text[])',
      [ids, emails],
    );
    for (const email of emails) {
      const inbox = await (
        await fetch(
          `http://127.0.0.1:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
        )
      ).json();
      for (const message of inbox.messages ?? []) messages.add(message.ID);
    }
    if (messages.size)
      await fetch("http://127.0.0.1:8025/api/v1/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ IDs: [...messages] }),
      });
  } catch {
    console.error("Portal fixture cleanup did not finish.");
    process.exitCode = 1;
  }
  await db.end();
}

export {
  db,
  origin,
  messages,
  identity,
  person,
  api,
  ok,
  worker,
  upload,
  page,
};
