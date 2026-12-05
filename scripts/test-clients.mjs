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
  throw Error("Client checks require local development services.");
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
    email: `qudio-client-test-${randomUUID()}@example.test`,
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
try {
  await db.connect();
  const owner = await person("Client module owner"),
    foreign = await person("Other client firm owner"),
    employee = await person("Assigned employee");
  const firmId = await firm(owner, "Client module test firm"),
    foreignFirm = await firm(foreign, "Other client module firm");
  await db.query(
    "INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), firmId, employee.id],
  );
  const base = `/api/firm/${firmId}/clients`,
    pageBase = `/firm/${firmId}/clients`;
  const profile = {
    name: "Client Integration Business",
    kind: "business",
    pan: "abcde1234f",
    gstin: "27abcde1234f1z5",
    email: "ACCOUNTS@EXAMPLE.TEST",
    address: "Line 1\nLine 2",
  };
  const post = (body, account = owner) => api("POST", base, body, account);
  assert.equal((await api("GET", base)).response.status, 401);
  assert.equal(
    (await post({ ...profile, requestId: randomUUID() }, employee)).response
      .status,
    403,
  );
  assert.equal(
    (await api("GET", base, undefined, foreign)).response.status,
    404,
  );
  assert.equal(
    (
      await api("POST", base, { ...profile, requestId: randomUUID() }, owner, {
        Origin: "https://untrusted.example",
      })
    ).response.status,
    403,
  );
  check(
    "client access requires MFA, live membership and an owner/admin for writes",
  );

  const requestId = randomUUID();
  const created = await Promise.all(
    Array.from({ length: 3 }, () =>
      post({
        ...profile,
        requestId,
        firmId: foreignFirm,
        createdBy: foreign.id,
        archivedAt: "2026-01-01",
      }),
    ),
  );
  for (const result of created) assert.equal(result.response.status, 200);
  const clientId = created[0].json.client.id,
    resource = `${base}/${clientId}`,
    clientPage = `${pageBase}/${clientId}`;
  assert.ok(created.every((result) => result.json.client.id === clientId));
  assert.equal(created[0].json.client.firmId, firmId);
  assert.equal(created[0].json.client.archivedAt, null);
  assert.equal(created[0].json.client.pan, "ABCDE1234F");
  assert.equal(created[0].json.client.email, "accounts@example.test");
  assert.ok(
    !Object.hasOwn(created[0].json.client, "requestId") &&
      !Object.hasOwn(created[0].json.client, "createdBy"),
  );
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS count FROM client_event WHERE client_id=$1",
        [clientId],
      )
    ).rows[0].count,
    1,
  );
  assert.equal(
    (await post({ ...profile, name: "Different payload", requestId })).response
      .status,
    409,
  );
  check(
    "concurrent creation is idempotent, scoped to the current firm and audited once",
  );

  assert.equal(
    (await post({ ...profile, pan: "bad", requestId: randomUUID() })).response
      .status,
    400,
  );
  assert.equal(
    (await post({ ...profile, kind: "other", requestId: randomUUID() }))
      .response.status,
    400,
  );
  const second = await post({
    name: "Private unassigned business",
    kind: "business",
    requestId: randomUUID(),
  });
  assert.equal(second.response.status, 200);
  const secondId = second.json.client.id;
  for (let i = 0; i < 20; i++)
    assert.equal(
      (
        await post({
          name: `Pagination Client ${String(i).padStart(2, "0")}`,
          kind: i % 2 ? "individual" : "business",
          requestId: randomUUID(),
        })
      ).response.status,
      200,
    );
  const listing = await api("GET", base, undefined, owner);
  assert.equal(listing.json.records.length, 20);
  assert.equal(listing.json.total, 22);
  assert.equal(listing.json.pages, 2);
  assert.equal(
    (await api("GET", `${base}?page=2`, undefined, owner)).json.records.length,
    2,
  );
  assert.equal(
    (await api("GET", `${base}?q=ABCDE1234F`, undefined, owner)).json.total,
    1,
  );
  assert.equal(
    (await api("GET", `${base}?kind=individual`, undefined, owner)).json.total,
    10,
  );
  assert.equal(
    (await api("GET", `${base}?q=%25`, undefined, owner)).json.total,
    0,
  );
  assert.equal(
    (await api("GET", `${base}?status=archived`, undefined, owner)).json.total,
    0,
  );
  check(
    "directory search, type/status filters and pagination use real scoped records",
  );

  for (const path of [
    pageBase,
    `${pageBase}/new`,
    clientPage,
    `${clientPage}/edit`,
    `${clientPage}/contacts`,
    `${clientPage}/activity`,
    ...["documents", "work", "billing", "engagements", "compliance"].map(
      (tab) => `${clientPage}/${tab}`,
    ),
  ])
    assert.equal(
      (await api("GET", path, undefined, owner)).response.status,
      200,
      "A client page did not render",
    );
  assert.equal(
    (await api("GET", `${clientPage}/not-a-tab`, undefined, owner)).response
      .status,
    404,
  );
  assert.equal(
    (await api("GET", clientPage, undefined, foreign)).response.status,
    404,
  );
  assert.equal(
    (await api("GET", resource, undefined, employee)).response.status,
    404,
  );
  check(
    "client detail tabs and forms render and refuse cross-firm or unassigned access",
  );

  let current = (await api("GET", resource, undefined, owner)).json.client;
  const update = await api(
    "PATCH",
    resource,
    { ...profile, name: "Updated Client Business", version: current.version },
    owner,
  );
  assert.equal(update.response.status, 200);
  assert.equal(update.json.client.version, current.version + 1);
  assert.equal(
    (
      await api(
        "PATCH",
        resource,
        { ...profile, version: current.version },
        owner,
      )
    ).response.status,
    409,
  );
  assert.equal(
    (
      await api(
        "PATCH",
        resource,
        { ...profile, version: update.json.client.version },
        foreign,
      )
    ).response.status,
    404,
  );
  check("client edits persist and stale versions cannot overwrite newer data");

  const contactBase = `${resource}/contacts`;
  const first = await api(
    "POST",
    contactBase,
    { name: "Primary Person", email: "PRIMARY@EXAMPLE.TEST", isPrimary: false },
    owner,
  );
  assert.equal(first.response.status, 200);
  assert.equal(first.json.contact.isPrimary, true);
  assert.equal(
    (
      await api(
        "POST",
        contactBase,
        { name: "Duplicate", email: "primary@example.test", isPrimary: true },
        owner,
      )
    ).response.status,
    409,
  );
  let detail = (await api("GET", resource, undefined, owner)).json;
  assert.equal(detail.contacts.length, 1);
  assert.equal(detail.contacts[0].isPrimary, true);
  const extra = await Promise.all(
    ["a", "b"].map((letter) =>
      api(
        "POST",
        contactBase,
        {
          name: `Contact ${letter}`,
          email: `${letter}@example.test`,
          isPrimary: true,
        },
        owner,
      ),
    ),
  );
  assert.ok(extra.every((result) => result.response.status === 200));
  detail = (await api("GET", resource, undefined, owner)).json;
  assert.equal(detail.contacts.filter((item) => item.isPrimary).length, 1);
  const primary = detail.contacts.find((item) => item.isPrimary);
  assert.equal(
    (
      await api(
        "DELETE",
        `${contactBase}/${primary.id}`,
        { version: primary.version },
        owner,
      )
    ).response.status,
    200,
  );
  detail = (await api("GET", resource, undefined, owner)).json;
  assert.equal(detail.contacts.length, 2);
  assert.equal(detail.contacts.filter((item) => item.isPrimary).length, 1);
  const contact = detail.contacts[0];
  const editedContact = await api(
    "PATCH",
    `${contactBase}/${contact.id}`,
    { ...contact, name: "Edited contact" },
    owner,
  );
  assert.equal(editedContact.response.status, 200);
  assert.equal(
    (
      await api(
        "PATCH",
        `${contactBase}/${contact.id}`,
        { ...contact, name: "Stale contact" },
        owner,
      )
    ).response.status,
    409,
  );
  assert.equal(
    (
      await api(
        "PATCH",
        `${base}/${secondId}/contacts/${contact.id}`,
        { ...editedContact.json.contact, name: "Wrong client" },
        owner,
      )
    ).response.status,
    404,
  );
  check(
    "contact changes preserve one primary, reject duplicates and prevent stale or cross-client edits",
  );

  current = detail.client;
  assert.equal(
    (
      await api(
        "PUT",
        `${resource}/assignments`,
        { version: current.version, userIds: [foreign.id] },
        owner,
      )
    ).response.status,
    400,
  );
  assert.equal(
    (
      await api(
        "PUT",
        `${resource}/assignments`,
        { version: current.version, userIds: [employee.id] },
        owner,
      )
    ).response.status,
    200,
  );
  assert.equal(
    (await api("GET", resource, undefined, employee)).response.status,
    200,
  );
  const assignedList = await api("GET", base, undefined, employee);
  assert.equal(assignedList.json.total, 1);
  assert.equal(assignedList.json.summary.active, 1);
  assert.equal(assignedList.json.records[0].id, clientId);
  assert.equal(
    (await api("GET", `${base}/${secondId}`, undefined, employee)).response
      .status,
    404,
  );
  assert.equal(
    (
      await api(
        "POST",
        contactBase,
        { name: "Forbidden", email: "forbidden@example.test" },
        employee,
      )
    ).response.status,
    403,
  );
  assert.equal(
    (await api("GET", `${resource}/employees`, undefined, employee)).response
      .status,
    403,
  );
  assert.equal(
    (
      await api(
        "GET",
        `${resource}/employees?q=${encodeURIComponent(employee.email)}`,
        undefined,
        owner,
      )
    ).json.total,
    1,
  );
  assert.equal(
    (await api("GET", `${clientPage}/contacts`, undefined, employee)).response
      .status,
    200,
  );
  check(
    "assigned employees have read-only access to their clients and cannot browse staff choices",
  );

  current = (await api("GET", resource, undefined, owner)).json.client;
  assert.equal(
    (
      await api(
        "PUT",
        `${resource}/assignments`,
        { version: current.version, userIds: [] },
        owner,
      )
    ).response.status,
    200,
  );
  assert.equal(
    (await api("GET", resource, undefined, employee)).response.status,
    404,
  );
  current = (await api("GET", resource, undefined, owner)).json.client;
  await api(
    "PUT",
    `${resource}/assignments`,
    { version: current.version, userIds: [employee.id] },
    owner,
  );
  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    firmId,
    employee.id,
  ]);
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS count FROM client_assignment WHERE client_id=$1 AND user_id=$2",
        [clientId, employee.id],
      )
    ).rows[0].count,
    0,
  );
  await db.query(
    "INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), firmId, employee.id],
  );
  assert.equal(
    (await api("GET", resource, undefined, employee)).response.status,
    404,
  );
  check(
    "removing assignments or memberships revokes client access without silently restoring grants",
  );

  current = (await api("GET", resource, undefined, owner)).json.client;
  const archive = await api(
    "POST",
    `${resource}/archive`,
    { version: current.version, archived: true },
    owner,
  );
  assert.equal(archive.response.status, 200);
  assert.ok(archive.json.client.archivedAt);
  assert.equal(
    (
      await api(
        "PATCH",
        resource,
        { ...profile, version: archive.json.client.version },
        owner,
      )
    ).response.status,
    409,
  );
  assert.equal(
    (
      await api(
        "POST",
        contactBase,
        { name: "Blocked by archive", email: "archived@example.test" },
        owner,
      )
    ).response.status,
    409,
  );
  assert.equal(
    (
      await api(
        "PUT",
        `${resource}/assignments`,
        { version: archive.json.client.version, userIds: [] },
        owner,
      )
    ).response.status,
    409,
  );
  assert.equal(
    (await api("GET", `${base}?status=archived`, undefined, owner)).json.total,
    1,
  );
  assert.equal(
    (await api("GET", `${base}?status=active`, undefined, owner)).json.total,
    21,
  );
  const keptContacts = (await api("GET", resource, undefined, owner)).json
    .contacts.length;
  assert.equal(keptContacts, 2);
  const restore = await api(
    "POST",
    `${resource}/archive`,
    { version: archive.json.client.version, archived: false },
    owner,
  );
  assert.equal(restore.response.status, 200);
  assert.equal(restore.json.client.id, clientId);
  assert.equal(restore.json.client.archivedAt, null);
  const history = await db.query(
    "SELECT action FROM client_event WHERE client_id=$1",
    [clientId],
  );
  assert.ok(
    history.rows.some((row) => row.action === "client.archived") &&
      history.rows.some((row) => row.action === "client.restored"),
  );
  check(
    "archiving is reversible, preserves contacts/history and blocks changes until restoration",
  );

  await assert.rejects(
    db.query(
      "INSERT INTO client_assignment(firm_id,client_id,user_id) VALUES($1,$2,$3)",
      [foreignFirm, clientId, foreign.id],
    ),
    (error) => error.code === "23503",
  );
  await assert.rejects(
    db.query(
      "INSERT INTO client_contact(id,firm_id,client_id,name,email) VALUES($1,$2,$3,'Wrong firm','wrong@example.test')",
      [randomUUID(), foreignFirm, clientId],
    ),
    (error) => error.code === "23503",
  );
  check("database constraints prevent cross-firm contact and assignment links");
  console.log(
    `Client integration checks passed: ${passed}. Only test-owned firms and accounts will be removed.`,
  );
} catch (error) {
  console.error(`Client integration check failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  try {
    const emails = accounts.map((account) => account.email);
    if (emails.length) {
      const found = await db.query(
        'SELECT id FROM "user" WHERE email=ANY($1::text[])',
        [emails],
      );
      const ids = found.rows.map((row) => row.id);
      await db.query(
        "DELETE FROM organization WHERE id IN (SELECT id FROM firm WHERE created_by=ANY($1::text[]))",
        [ids],
      );
      await db.query("DELETE FROM verification WHERE value=ANY($1::text[])", [
        ids,
      ]);
      await db.query("DELETE FROM rate_limit WHERE key=ANY($1::text[])", [
        ids.flatMap((id) => [
          `qudio:client-write:${id}`,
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
    console.error(
      "Fixture cleanup did not finish; only uniquely named client test fixtures were targeted.",
    );
    process.exitCode = 1;
  }
  await db.end();
}
