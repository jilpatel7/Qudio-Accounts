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
  throw Error("Search checks require local development services.");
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
    email: `qudio-search-test-${randomUUID()}@example.test`,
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
  const r = await api(method, path, body, account);
  assert.equal(r.response.status, 200, JSON.stringify(r.json));
  return r.json;
}
try {
  await db.connect();
  const owner = await person("Search owner"),
    foreign = await person("Other search owner"),
    employee = await person("Search employee");
  const firmId = await firm(owner, "Search fixture firm"),
    otherFirm = await firm(foreign, "Other search fixture firm");
  const base = `/api/firm/${firmId}/search`;
  await db.query(
    "INSERT INTO firm_preferences(firm_id,in_app_reminders,email_reminders) VALUES($1,false,false),($2,false,false)",
    [firmId, otherFirm],
  );
  await db.query(
    "INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), firmId, employee.id],
  );
  const ids = [];
  for (let i = 0; i < 25; i++) {
    const id = randomUUID();
    ids.push(id);
    await db.query(
      "INSERT INTO client(id,firm_id,request_id,name,kind,created_by) VALUES($1,$2,$3,$4,'business',$5)",
      [
        id,
        firmId,
        randomUUID(),
        `Search fixture ${String(i).padStart(2, "0")}`,
        owner.id,
      ],
    );
  }
  await db.query(
    "INSERT INTO client(id,firm_id,request_id,name,kind,created_by) VALUES($1,$2,$3,'Search fixture external','business',$4)",
    [randomUUID(), otherFirm, randomUUID(), foreign.id],
  );
  assert.equal((await api("GET", base + "?q=Search")).response.status, 401);
  assert.equal(
    (await api("GET", base + "?q=Search", undefined, foreign)).response.status,
    404,
  );
  check("anonymous and cross-firm searches are rejected");
  const first = await ok("GET", base + "?q=Search%20fixture", undefined, owner);
  const second = await ok(
    "GET",
    base + "?q=Search%20fixture&page=2",
    undefined,
    owner,
  );
  assert.equal(first.total, 25);
  assert.equal(first.records.length, 20);
  assert.equal(first.pages, 2);
  assert.equal(second.records.length, 5);
  assert.equal(second.page, 2);
  assert.equal(
    new Set([...first.records, ...second.records].map((r) => r.id)).size,
    25,
  );
  assert.ok(
    [...first.records, ...second.records].every((r) =>
      r.href.startsWith(`/firm/${firmId}/clients/`),
    ),
  );
  assert.equal(
    (
      await api("GET", base + "?q=Search", undefined, owner)
    ).response.headers.get("cache-control"),
    "private, no-store",
  );
  assert.equal((await ok("GET", base + "?q=x", undefined, owner)).total, 0);
  assert.equal(
    (await ok("GET", base + "?q=NoMatchRecord", undefined, owner)).total,
    0,
  );
  assert.equal(
    (await ok("GET", base + "?q=Search&page=999", undefined, owner)).page,
    2,
  );
  check(
    "20-row pages are stable, private, scoped and handle empty/short/out-of-range queries",
  );
  await db.query(
    "INSERT INTO client_assignment(firm_id,client_id,user_id) VALUES($1,$2,$3)",
    [firmId, ids[0], employee.id],
  );
  const invoice = randomUUID();
  await db.query(
    "INSERT INTO invoice(id,firm_id,client_id,request_id,state,issued_on,due_date,lines,subtotal,discount,cgst,sgst,igst,total,created_by) VALUES($1,$2,$3,$4,'draft',current_date,current_date,'[]'::jsonb,1000,0,0,0,0,1000,$5)",
    [invoice, firmId, ids[0], randomUUID(), owner.id],
  );
  const visible = await ok(
    "GET",
    base + "?q=Search%20fixture%2000",
    undefined,
    employee,
  );
  assert.deepEqual(
    visible.records.map((r) => r.id),
    [ids[0]],
  );
  assert.equal(
    (
      await ok("GET", base + "?q=Search%20fixture%2000", undefined, owner)
    ).records.some((r) => r.kind === "invoice"),
    true,
  );
  await db.query(
    "DELETE FROM client_assignment WHERE firm_id=$1 AND user_id=$2",
    [firmId, employee.id],
  );
  assert.equal(
    (await ok("GET", base + "?q=Search", undefined, employee)).total,
    0,
  );
  await db.query("UPDATE client SET archived_at=now() WHERE id=$1", [ids[0]]);
  assert.equal(
    (await ok("GET", base + "?q=Search%20fixture%2000", undefined, owner))
      .total,
    0,
  );
  check(
    "employee billing stays hidden and revocations/archive take effect on the next page request",
  );
  const oldPage = await fetch(origin + `/firm/${firmId}/search`, {
    headers: { Cookie: owner.cookies.header() },
  });
  assert.equal(oldPage.status, 404);
  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    firmId,
    employee.id,
  ]);
  assert.equal(
    (await api("GET", base + "?q=Search", undefined, employee)).response.status,
    404,
  );
  check(
    "separate search page is removed and removed memberships lose API access",
  );
  console.log(`Search integration checks passed: ${passed}.`);
} catch (error) {
  console.error(`Search check failed: ${error.stack}`);
  process.exitCode = 1;
} finally {
  try {
    const emails = accounts.map((a) => a.email);
    if (emails.length) {
      const found = await db.query(
          'SELECT id FROM "user" WHERE email=ANY($1::text[])',
          [emails],
        ),
        ids = found.rows.map((r) => r.id);
      await db.query(
        "DELETE FROM organization WHERE id IN (SELECT id FROM firm WHERE created_by=ANY($1::text[]))",
        [ids],
      );
      await db.query("DELETE FROM verification WHERE value=ANY($1::text[])", [
        ids,
      ]);
      await db.query("DELETE FROM rate_limit WHERE key=ANY($1::text[])", [
        ids.flatMap((id) => [
          `qudio:first-firm:${id}`,
          `qudio:enrollment:${id}`,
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
    console.error("Attention fixture cleanup did not finish.");
    process.exitCode = 1;
  }
  await db.end();
}
