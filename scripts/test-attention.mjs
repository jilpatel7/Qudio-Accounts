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
  throw Error("Attention checks require local development services.");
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
    email: `qudio-attention-test-${randomUUID()}@example.test`,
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
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const yesterday = new Date(new Date(today + "T00:00:00Z").getTime() - 86400000)
  .toISOString()
  .slice(0, 10);
async function fixtureClient(firmId, owner, name) {
  const id = randomUUID();
  await db.query(
    "INSERT INTO client(id,firm_id,request_id,name,kind,created_by) VALUES($1,$2,$3,$4,'business',$5)",
    [id, firmId, randomUUID(), name, owner.id],
  );
  const engagementId = randomUUID();
  await db.query(
    "INSERT INTO engagement(id,firm_id,client_id,request_id,name,category,cadence,starts_on,created_by) VALUES($1,$2,$3,$4,'Attention service','accounting','monthly',$5,$6)",
    [engagementId, firmId, id, randomUUID(), today, owner.id],
  );
  return { id, engagementId };
}
async function fixtureWork(firmId, c, owner, assignee, status) {
  const id = randomUUID();
  await db.query(
    "INSERT INTO work_item(id,firm_id,client_id,engagement_id,request_id,title,period,statutory_date,status,assignee_id,created_by) VALUES($1,$2,$3,$4,$5,'Attention work','Current period',$6,$7,$8,$9)",
    [
      id,
      firmId,
      c.id,
      c.engagementId,
      randomUUID(),
      yesterday,
      status,
      assignee.id,
      owner.id,
    ],
  );
  return id;
}
async function fixtureDeadline(firmId, c, owner, workId, status, dueDate) {
  await db.query(
    "INSERT INTO compliance_deadline(id,firm_id,client_id,work_id,request_id,title,period,due_date,status,created_by) VALUES($1,$2,$3,$4,$5,'Attention deadline','Current period',$6,$7,$8)",
    [
      randomUUID(),
      firmId,
      c.id,
      workId,
      randomUUID(),
      dueDate,
      status,
      owner.id,
    ],
  );
}
async function fixtureInvoice(firmId, c, owner, state, paid = 0) {
  const id = randomUUID();
  await db.query(
    "INSERT INTO invoice(id,firm_id,client_id,request_id,state,issued_on,due_date,lines,subtotal,discount,cgst,sgst,igst,total,created_by) VALUES($1,$2,$3,$4,$5,$6,$6,'[]'::jsonb,1000,0,0,0,0,1000,$7)",
    [id, firmId, c.id, randomUUID(), state, today, owner.id],
  );
  if (paid)
    await db.query(
      "INSERT INTO invoice_payment(id,firm_id,invoice_id,request_id,amount,paid_on,method,created_by) VALUES($1,$2,$3,$4,$5,$6,'bank',$7)",
      [randomUUID(), firmId, id, randomUUID(), paid, today, owner.id],
    );
  return id;
}
async function fixtureNotification(firmId, recipient, workId, read = false) {
  await db.query(
    "INSERT INTO notification(id,firm_id,user_id,entity_kind,entity_id,dedupe_key,title,message,href,read_at) VALUES($1,$2,$3,'work',$4,$5,'Attention reminder','Fixture reminder',$6,$7)",
    [
      randomUUID(),
      firmId,
      recipient.id,
      workId,
      randomUUID(),
      `/firm/${firmId}/work/${workId}`,
      read ? new Date() : null,
    ],
  );
}
try {
  await db.connect();
  const owner = await person("Attention owner"),
    foreign = await person("Other attention owner"),
    employee = await person("Attention employee"),
    firmId = await firm(owner, "Attention fixture firm"),
    otherFirm = await firm(foreign, "Other attention fixture firm"),
    base = `/api/firm/${firmId}/attention`;
  // Prevent a separately running local worker from producing extra fixture notifications.
  await db.query(
    "INSERT INTO firm_preferences(firm_id,in_app_reminders,email_reminders) VALUES($1,false,false),($2,false,false)",
    [firmId, otherFirm],
  );
  await db.query(
    "INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), firmId, employee.id],
  );
  const assigned = await fixtureClient(firmId, owner, "Assigned client"),
    hidden = await fixtureClient(firmId, owner, "Hidden client"),
    external = await fixtureClient(otherFirm, foreign, "Other firm client");
  await db.query(
    "INSERT INTO client_assignment(firm_id,client_id,user_id) VALUES($1,$2,$3)",
    [firmId, assigned.id, employee.id],
  );
  const open = await fixtureWork(firmId, assigned, owner, employee, "todo"),
    completed = await fixtureWork(firmId, assigned, owner, owner, "completed"),
    unassigned = await fixtureWork(firmId, hidden, owner, owner, "todo");
  await fixtureWork(firmId, assigned, owner, owner, "cancelled");
  const externalWork = await fixtureWork(
    otherFirm,
    external,
    foreign,
    foreign,
    "todo",
  );
  await fixtureDeadline(firmId, assigned, owner, open, "pending", yesterday);
  await fixtureDeadline(
    firmId,
    assigned,
    owner,
    open,
    "acknowledged",
    yesterday,
  );
  await fixtureDeadline(firmId, assigned, owner, open, "pending", today);
  await fixtureDeadline(firmId, hidden, owner, null, "pending", yesterday);
  await fixtureDeadline(
    firmId,
    assigned,
    owner,
    completed,
    "pending",
    yesterday,
  );
  await fixtureInvoice(firmId, assigned, owner, "issued");
  const fullyPaid = await fixtureInvoice(
    firmId,
    assigned,
    owner,
    "issued",
    1000,
  );
  await fixtureInvoice(firmId, assigned, owner, "draft");
  await fixtureInvoice(firmId, assigned, owner, "void");
  await fixtureInvoice(firmId, hidden, owner, "issued", 100);
  await fixtureInvoice(otherFirm, external, foreign, "issued");
  await fixtureNotification(firmId, owner, open);
  await fixtureNotification(firmId, owner, unassigned, true);
  await fixtureNotification(firmId, employee, open);
  await fixtureNotification(firmId, employee, unassigned);
  await fixtureNotification(otherFirm, foreign, externalWork);
  assert.equal((await api("GET", base)).response.status, 401);
  assert.equal(
    (await api("GET", base, undefined, foreign)).response.status,
    404,
  );
  check("attention endpoint rejects anonymous and cross-firm requests");
  const ownerCounts = await ok("GET", base, undefined, owner);
  assert.deepEqual(ownerCounts, {
    work: 2,
    compliance: 5,
    billing: 2,
    notifications: 1,
  });
  check(
    "owner badges count only open work, overdue pending deadlines, unpaid issued invoices and unread notifications",
  );
  const employeeCounts = await ok("GET", base, undefined, employee);
  assert.deepEqual(employeeCounts, {
    work: 1,
    compliance: 2,
    billing: 0,
    notifications: 1,
  });
  check(
    "employee counts respect client and work assignments and never expose billing totals",
  );
  await db.query(
    "UPDATE invoice_payment SET reversed_at=now() WHERE invoice_id=$1",
    [fullyPaid],
  );
  assert.equal((await ok("GET", base, undefined, owner)).billing, 3);
  check("reversed receipts restore unpaid invoice counts");
  await db.query(
    "DELETE FROM client_assignment WHERE firm_id=$1 AND client_id=$2 AND user_id=$3",
    [firmId, assigned.id, employee.id],
  );
  assert.deepEqual(await ok("GET", base, undefined, employee), {
    work: 0,
    compliance: 0,
    billing: 0,
    notifications: 0,
  });
  check(
    "revoking assignments clears work, deadline and notification badges on subsequent reads",
  );
  await db.query("UPDATE client SET archived_at=now() WHERE id=$1", [
    assigned.id,
  ]);
  const archivedCounts = await ok("GET", base, undefined, owner);
  assert.equal(archivedCounts.work, 1);
  assert.equal(archivedCounts.compliance, 2);
  assert.equal(archivedCounts.billing, 3);
  check(
    "archived clients stop operational alerts while unpaid financial history remains visible",
  );
  const response = await api("GET", base, undefined, owner);
  assert.equal(
    response.response.headers.get("cache-control"),
    "private, no-store",
  );
  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    firmId,
    employee.id,
  ]);
  assert.equal(
    (await api("GET", base, undefined, employee)).response.status,
    404,
  );
  check(
    "counts are never cached publicly and removed memberships lose access immediately",
  );
  console.log(`Attention integration checks passed: ${passed}.`);
} catch (error) {
  console.error(`Attention check failed: ${error.stack}`);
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
