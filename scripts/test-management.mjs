import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import {
  createCookieJar,
  requestJSON,
  requestAuth,
  findEmailLink,
  followMailAuthLink,
} from "./lib/auth-test-helpers.mjs";
process.loadEnvFile(".env.local");
const origin = new URL(process.env.BETTER_AUTH_URL).origin,
  databaseURL = new URL(process.env.DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(new URL(origin).hostname) ||
  !["localhost", "127.0.0.1"].includes(databaseURL.hostname) ||
  databaseURL.pathname !== "/qudio_development"
)
  throw Error("Management checks require local development services.");
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const accounts = [],
  messages = new Set();
let passed = 0;
const check = (label) => {
  passed++;
  console.log(`PASS ${label}`);
};
const api = (method, path, body, account, headers) =>
  requestJSON(origin, path, body, account?.cookies, headers, method);
async function person(name) {
  const account = {
    email: `qudio-management-test-${randomUUID()}@example.test`,
    password: `A client test passphrase ${randomUUID()}`,
    cookies: createCookieJar(),
  };
  accounts.push(account);
  assert.equal(
    (
      await requestAuth(origin, "sign-up/email", {
        name,
        email: account.email,
        password: account.password,
        callbackURL: "/login?verified=1",
      })
    ).response.status,
    200,
  );
  await followMailAuthLink(
    origin,
    await findEmailLink({
      origin,
      email: account.email,
      subject: "Verify your Qudio Accounts email",
      messages,
    }),
  );
  assert.equal(
    (
      await requestAuth(
        origin,
        "sign-in/email",
        { email: account.email, password: account.password },
        account.cookies,
      )
    ).response.status,
    200,
  );
  const enrollment = await api("POST", "/api/security/enrollment", {}, account);
  assert.equal(enrollment.response.status, 200);
  const secret = base32.decode(
    new URL(enrollment.json.totpURI).searchParams.get("secret"),
  );
  assert.equal(
    (
      await requestAuth(
        origin,
        "two-factor/verify-totp",
        { code: await createOTP(secret).totp() },
        account.cookies,
      )
    ).response.status,
    200,
  );
  account.id = (
    await requestAuth(origin, "get-session", undefined, account.cookies)
  ).json.user.id;
  return account;
}
async function firm(account, name) {
  const result = await api(
    "POST",
    "/api/firm/onboarding",
    { name, practiceType: "team" },
    account,
  );
  assert.equal(result.response.status, 200);
  return result.json.firm.id;
}

async function ok(method, path, body, account) {
  const result = await api(method, path, body, account);
  assert.equal(result.response.status, 200, JSON.stringify(result.json));
  return result.json;
}
const deliver = (firmId) =>
  promisify(execFile)(
    process.execPath,
    [
      "--experimental-strip-types",
      "scripts/worker.mjs",
      "--once",
      "--firm",
      firmId,
    ],
    { timeout: 30000 },
  );
try {
  await db.connect();
  const owner = await person("Management owner"),
    invitee = await person("Invited employee"),
    outsider = await person("Other firm owner");
  const firmId = await firm(owner, "Management fixture firm"),
    otherFirm = await firm(outsider, "Other management firm"),
    base = `/api/firm/${firmId}`;
  let invite = await ok(
    "POST",
    base + "/invitations",
    { kind: "staff", email: invitee.email, role: "member" },
    owner,
  );
  const stored = await db.query(
    "SELECT token_hash FROM access_invitation WHERE id=$1",
    [invite.id],
  );
  assert.match(stored.rows[0].token_hash, /^[a-f0-9]{64}$/);
  const job = await db.query(
    "SELECT state,payload FROM mail_job WHERE entity_id=$1",
    [invite.id],
  );
  assert.equal(job.rows[0].state, "pending");
  assert.equal(job.rows[0].payload.includes("/invitations/"), false);
  assert.equal(
    (
      await api(
        "POST",
        base + "/invitations",
        { kind: "staff", email: invitee.email, role: "member" },
        owner,
      )
    ).response.status,
    409,
  );
  invite = await ok(
    "PATCH",
    base + `/invitations/${invite.id}`,
    { action: "resend", version: invite.version },
    owner,
  );
  assert.notEqual(
    (
      await db.query("SELECT token_hash FROM access_invitation WHERE id=$1", [
        invite.id,
      ])
    ).rows[0].token_hash,
    stored.rows[0].token_hash,
  );
  await deliver(firmId);
  const emailLink = await findEmailLink({
      origin,
      email: invitee.email,
      subject: "Join your team on Qudio Accounts",
      messages,
    }),
    token = emailLink.pathname.split("/").pop();
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM mail_job WHERE entity_id=$1 AND state='sent'",
        [invite.id],
      )
    ).rows[0].n,
    1,
  );
  check(
    "invitations store only token hashes, encrypt queued payloads and rotate tokens on resend",
  );
  assert.equal(
    (await api("POST", "/api/invitations/accept", { token }, outsider)).response
      .status,
    404,
  );
  const race = await Promise.all([
    api("POST", "/api/invitations/accept", { token }, invitee),
    api("POST", "/api/invitations/accept", { token }, invitee),
  ]);
  assert.deepEqual(race.map((r) => r.response.status).sort(), [200, 409]);
  let membership = (
    await db.query(
      "SELECT id,role FROM member WHERE organization_id=$1 AND user_id=$2",
      [firmId, invitee.id],
    )
  ).rows[0];
  assert.equal(membership.role, "member");
  assert.equal(
    (
      await api(
        "POST",
        base + "/invitations",
        { kind: "staff", email: "other@example.test", role: "member" },
        invitee,
      )
    ).response.status,
    403,
  );
  await ok(
    "PATCH",
    base + `/team/${membership.id}`,
    { action: "role", expectedRole: "member", role: "admin" },
    owner,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + "/invitations",
        { kind: "staff", email: "other@example.test", role: "admin" },
        invitee,
      )
    ).response.status,
    403,
  );
  const ownerMembership = (
    await db.query(
      "SELECT id FROM member WHERE organization_id=$1 AND user_id=$2",
      [firmId, owner.id],
    )
  ).rows[0];
  assert.equal(
    (
      await api(
        "PATCH",
        base + `/team/${ownerMembership.id}`,
        { action: "remove", expectedRole: "owner" },
        owner,
      )
    ).response.status,
    403,
  );
  check(
    "acceptance binds verified email, is single use, and enforces owner/admin role boundaries",
  );
  const client = (
    await ok(
      "POST",
      base + "/clients",
      {
        name: "Invited client business",
        kind: "business",
        requestId: randomUUID(),
      },
      owner,
    )
  ).client;
  await ok(
    "POST",
    base + `/clients/${client.id}/contacts`,
    { name: "Client representative", email: outsider.email, isPrimary: true },
    owner,
  );
  let clientInvite = await ok(
    "POST",
    base + "/invitations",
    { kind: "client", clientId: client.id, email: outsider.email },
    owner,
  );
  await deliver(firmId);
  const clientLink = await findEmailLink({
      origin,
      email: outsider.email,
      subject: "Your Qudio Accounts client invitation",
      messages,
    }),
    clientToken = clientLink.pathname.split("/").pop();
  await ok("POST", "/api/invitations/accept", { token: clientToken }, outsider);
  const grants = await db.query(
    "SELECT id,version FROM client_access_grant WHERE firm_id=$1 AND client_id=$2 AND user_id=$3",
    [firmId, client.id, outsider.id],
  );
  assert.equal(grants.rowCount, 1);
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM member WHERE organization_id=$1 AND user_id=$2",
        [firmId, outsider.id],
      )
    ).rows[0].n,
    0,
  );
  await ok(
    "POST",
    base + `/client-grants/${grants.rows[0].id}`,
    { version: 1 },
    owner,
  );
  assert.ok(
    (
      await db.query("SELECT revoked_at FROM client_access_grant WHERE id=$1", [
        grants.rows[0].id,
      ])
    ).rows[0].revoked_at,
  );
  check(
    "client invitations create revocable business grants without creating staff memberships",
  );
  const pending = await ok(
    "POST",
    base + "/invitations",
    {
      kind: "staff",
      email: "qudio-management-pending@example.test",
      role: "member",
    },
    owner,
  );
  await ok(
    "PATCH",
    base + `/invitations/${pending.id}`,
    { action: "revoke", version: pending.version },
    owner,
  );
  await deliver(firmId);
  assert.equal(
    (
      await db.query("SELECT state FROM mail_job WHERE entity_id=$1", [
        pending.id,
      ])
    ).rows[0].state,
    "cancelled",
  );
  await ok(
    "PATCH",
    base + `/team/${membership.id}`,
    { action: "remove", expectedRole: "admin" },
    owner,
  );
  assert.equal(
    (await api("GET", base + "/clients", undefined, invitee)).response.status,
    404,
  );
  check(
    "revoked invitations are not delivered and removing staff revokes live access",
  );
  for (const path of [
    `/firm/${firmId}/team`,
    `/firm/${firmId}/clients/${client.id}/contacts`,
    `/invitations/${token}`,
  ]) {
    const response = await fetch(origin + path, {
      headers: { Cookie: owner.cookies.header() },
      redirect: "manual",
    });
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.equal(text.includes('"tokenHash"'), false);
  }
  check(
    "team and client access management pages render without exposing invitation secrets",
  );
  console.log(`Management integration checks passed: ${passed}.`);
} catch (error) {
  console.error(`Management check failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  try {
    const emails = accounts.map((a) => a.email);
    if (emails.length) {
      const rows = await db.query(
          'SELECT id FROM "user" WHERE email=ANY($1::text[])',
          [emails],
        ),
        ids = rows.rows.map((r) => r.id);
      await db.query(
        "DELETE FROM organization WHERE id IN (SELECT id FROM firm WHERE created_by=ANY($1::text[]))",
        [ids],
      );
      await db.query("DELETE FROM verification WHERE value=ANY($1::text[])", [
        ids,
      ]);
      await db.query("DELETE FROM rate_limit WHERE key=ANY($1::text[])", [
        ids.flatMap((id) => [
          `qudio:management:${id}`,
          `qudio:first-firm:${id}`,
          `qudio:enrollment:${id}`,
          `qudio:client-write:${id}`,
        ]),
      ]);
      await db.query(
        'DELETE FROM "user" WHERE id=ANY($1::text[]) AND email=ANY($2::text[])',
        [ids, emails],
      );
    }
    if (messages.size)
      await fetch("http://127.0.0.1:8025/api/v1/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ IDs: [...messages] }),
      });
  } catch {
    console.error("Management fixture cleanup did not finish.");
    process.exitCode = 1;
  }
  await db.end();
}
