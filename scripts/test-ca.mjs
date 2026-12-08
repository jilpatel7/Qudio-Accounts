import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { symmetricEncrypt } from "better-auth/crypto";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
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
  throw Error("CA checks require local development services.");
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
    email: `qudio-ca-test-${randomUUID()}@example.test`,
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
const worker = (firmId, env = {}) =>
  promisify(execFile)(
    process.execPath,
    [
      "--experimental-strip-types",
      "scripts/worker.mjs",
      "--once",
      "--firm",
      firmId,
    ],
    { timeout: 45000, env: { ...process.env, ...env } },
  );
const date = (delta = 0) => {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + delta);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
};
try {
  await db.connect();
  const owner = await person("CA completion owner"),
    foreign = await person("Other CA owner"),
    employee = await person("Assigned CA employee"),
    firmId = await firm(owner, "CA completion firm"),
    foreignFirm = await firm(foreign, "Other CA fixture firm"),
    base = `/api/firm/${firmId}`,
    web = `/firm/${firmId}`;
  await db.query(
    "INSERT INTO member(id,organization_id,user_id,role,created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), firmId, employee.id],
  );
  const client = (
    await ok(
      "POST",
      base + "/clients",
      {
        requestId: randomUUID(),
        name: "CA fixture business",
        kind: "business",
        pan: "ABCDE1234F",
        address: "Buyer fixture address",
      },
      owner,
    )
  ).client;
  await ok(
    "PUT",
    base + `/clients/${client.id}/assignments`,
    { version: client.version, userIds: [employee.id] },
    owner,
  );
  const preference = {
    legalName: "Fixture Legal Practice",
    address: "Seller fixture address",
    email: owner.email,
    gstin: "27ABCDE1234F1Z5",
    invoicePrefix: "INV",
    timeZone: "Asia/Kolkata",
    reminderDays: 3,
    emailReminders: false,
    inAppReminders: true,
    version: 1,
  };
  await ok("PATCH", base + "/preferences", preference, owner);
  assert.equal(
    (await api("PATCH", base + "/preferences", preference, employee)).response
      .status,
    403,
  );
  const draft = {
    clientId: client.id,
    issuedOn: date(-7),
    dueDate: date(-1),
    taxMode: "intra",
    placeOfSupply: "Maharashtra 27",
    lines: [
      {
        description: "CA fixture professional fees",
        quantity: "2",
        rate: "1000.00",
        discountRate: "10",
        taxRate: "18",
      },
    ],
    requestId: randomUUID(),
  };
  let inv = await ok("POST", base + "/billing", draft, owner);
  assert.equal(inv.total, 212400);
  assert.equal((await ok("POST", base + "/billing", draft, owner)).id, inv.id);
  assert.equal(
    (await api("POST", base + "/billing", draft, employee)).response.status,
    403,
  );
  assert.equal(
    (await api("POST", base + "/billing", draft, foreign)).response.status,
    404,
  );
  inv = await ok(
    "POST",
    base + `/billing/${inv.id}/status`,
    { action: "issue", version: inv.version },
    owner,
  );
  assert.match(inv.number, /^INV\/\d{4}\/\d{6}$/);
  assert.equal(
    (
      await api(
        "PATCH",
        base + `/billing/${inv.id}`,
        { ...draft, version: inv.version },
        owner,
      )
    ).response.status,
    409,
  );
  await ok(
    "PATCH",
    base + "/preferences",
    { ...preference, legalName: "Changed Practice", version: 2 },
    owner,
  );
  assert.equal(
    (await db.query("SELECT seller FROM invoice WHERE id=$1", [inv.id])).rows[0]
      .seller.name,
    "Fixture Legal Practice",
  );
  check(
    "exact invoice totals, idempotent drafts, immutable issued snapshots and billing role restrictions",
  );
  const payments = [
      {
        amount: "1500.00",
        paidOn: date(),
        method: "bank",
        reference: "Receipt A",
        version: inv.version,
        requestId: randomUUID(),
      },
      {
        amount: "1500.00",
        paidOn: date(),
        method: "bank",
        reference: "Receipt B",
        version: inv.version,
        requestId: randomUUID(),
      },
    ],
    race = await Promise.all(
      payments.map((body) =>
        api("POST", base + `/billing/${inv.id}/payments`, body, owner),
      ),
    );
  assert.deepEqual(race.map((r) => r.response.status).sort(), [200, 409]);
  const winner = race.findIndex((r) => r.response.status === 200),
    payment = race[winner].json;
  assert.equal(
    (
      await ok(
        "POST",
        base + `/billing/${inv.id}/payments`,
        payments[winner],
        owner,
      )
    ).id,
    payment.id,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + `/billing/${inv.id}/status`,
        { action: "void", reason: "Correction", version: inv.version + 1 },
        owner,
      )
    ).response.status,
    409,
  );
  await ok(
    "POST",
    base + `/billing/${inv.id}/payments/${payment.id}/reverse`,
    { version: 1, reason: "Duplicate bank entry" },
    owner,
  );
  const balance = (
    await ok("GET", base + "/billing", undefined, owner)
  ).records.find((r) => r.id === inv.id);
  assert.equal(balance.paid, 0);
  check(
    "concurrent payments cannot overpay, retries do not duplicate receipts and reversals preserve balances",
  );
  const engagement = (
    await ok(
      "POST",
      base + "/engagements",
      {
        clientId: client.id,
        name: "CA fixture recurring service",
        category: "accounting",
        cadence: "monthly",
        startsOn: date(-30),
        requestId: randomUUID(),
      },
      owner,
    )
  ).engagement;
  const work = (
    await ok(
      "POST",
      base + "/work",
      {
        engagementId: engagement.id,
        title: "CA fixture work",
        period: "Current month",
        targetDate: date(-1),
        priority: "normal",
        assigneeId: employee.id,
        reviewerId: owner.id,
        requestId: randomUUID(),
      },
      owner,
    )
  ).work;
  const filingProfile = {
    clientId: client.id,
    workId: work.id,
    title: "CA fixture filing",
    period: "Current month",
    dueDate: date(),
    status: "pending",
    requestId: randomUUID(),
  };
  let filing = await ok("POST", base + "/compliance", filingProfile, owner);
  assert.equal(
    (
      await api(
        "PATCH",
        base + `/compliance/${filing.id}`,
        { ...filingProfile, status: "acknowledged", version: 1 },
        owner,
      )
    ).response.status,
    400,
  );
  filing = await ok(
    "PATCH",
    base + `/compliance/${filing.id}`,
    {
      ...filingProfile,
      status: "acknowledged",
      filedOn: date(),
      reference: "ACK-FIXTURE-1",
      version: 1,
    },
    owner,
  );
  assert.equal(filing.status, "acknowledged");
  assert.equal(
    (await db.query("SELECT status FROM work_item WHERE id=$1", [work.id]))
      .rows[0].status,
    "todo",
  );
  check(
    "filing acknowledgement validates its date/reference and remains separate from work completion",
  );
  const csv =
    'name,kind,pan,gstin,email,phone,address\n"Imported, fixture A",business,,,,,"Line 1"\nImported fixture B,individual,,,,,Line 2';
  const preview = await ok("POST", base + "/clients/import", { csv }, owner);
  assert.equal(preview.valid, 2);
  const conflictCSV =
    "name,kind,pan,gstin,email,phone,address\nConflicting client,business,ABCDE1234F,,,,Address";
  assert.equal(
    (await ok("POST", base + "/clients/import", { csv: conflictCSV }, owner))
      .errors,
    1,
  );
  const importBody = { csv, confirm: true, requestId: randomUUID() },
    imported = await ok("POST", base + "/clients/import", importBody, owner);
  assert.equal(imported.created, 2);
  assert.equal(
    (await ok("POST", base + "/clients/import", importBody, owner)).created,
    0,
  );
  assert.equal(
    (await api("POST", base + "/clients/import", importBody, employee)).response
      .status,
    403,
  );
  check(
    "CSV preview and atomic confirmation import clients once without granting employees management access",
  );
  const ruleInput = {
      engagementId: engagement.id,
      title: "CA fixture generated work",
      cadence: "monthly",
      nextDate: date(),
      targetOffset: 2,
      statutoryOffset: 5,
      assigneeId: employee.id,
      reviewerId: owner.id,
      priority: "normal",
      requestId: randomUUID(),
    },
    rule = await ok("POST", base + "/automations", ruleInput, owner);
  await Promise.all([worker(firmId), worker(firmId)]);
  await worker(firmId);
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM work_item WHERE firm_id=$1 AND title='CA fixture generated work'",
        [firmId],
      )
    ).rows[0].n,
    1,
  );
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM notification WHERE firm_id=$1",
        [firmId],
      )
    ).rows[0].n,
    5,
  );
  check(
    "concurrent/repeated worker cycles generate each period once and deduplicate authorized reminders",
  );
  const logo = new FormData();
  logo.set("version", "3");
  logo.set(
    "file",
    new File(
      [
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM6sAAAAASUVORK5CYII=",
          "base64",
        ),
      ],
      "logo.png",
    ),
  );
  const logoResponse = await fetch(origin + base + "/logo", {
    method: "POST",
    headers: { Origin: origin, Cookie: owner.cookies.header() },
    body: logo,
  });
  assert.equal(logoResponse.status, 200, await logoResponse.text());
  assert.equal(
    (
      await fetch(origin + base + "/logo", {
        headers: { Cookie: employee.cookies.header() },
      })
    ).status,
    200,
  );
  assert.equal((await fetch(origin + base + "/logo")).status, 401);
  const currentPrefs = (
    await db.query("SELECT version FROM firm_preferences WHERE firm_id=$1", [
      firmId,
    ])
  ).rows[0];
  await ok(
    "PATCH",
    base + "/preferences",
    { ...preference, version: currentPrefs.version, emailReminders: true },
    owner,
  );
  await worker(firmId);
  const failedId = randomUUID(),
    payload = await symmetricEncrypt({
      key: process.env.BETTER_AUTH_SECRET,
      data: JSON.stringify({
        to: owner.email,
        subject: "CA fixture retry mail",
        text: "Local queue failure/retry fixture",
        recipientId: owner.id,
        triggerDate: date(-1),
      }),
    });
  await db.query(
    "INSERT INTO mail_job(id,firm_id,dedupe_key,kind,entity_id,payload) VALUES($1,$2,$3,'work_reminder',$4,$5)",
    [failedId, firmId, `fixture:${failedId}`, work.id, payload],
  );
  await worker(firmId, { SMTP_PORT: "65534" });
  assert.equal(
    (await db.query("SELECT attempts FROM mail_job WHERE id=$1", [failedId]))
      .rows[0].attempts,
    1,
  );
  await db.query(
    "UPDATE mail_job SET attempts=4,available_at=now() WHERE id=$1",
    [failedId],
  );
  await worker(firmId, { SMTP_PORT: "65534" });
  assert.equal(
    (await db.query("SELECT state FROM mail_job WHERE id=$1", [failedId]))
      .rows[0].state,
    "failed",
  );
  await ok("POST", base + `/deliveries/${failedId}/retry`, {}, owner);
  await worker(firmId);
  assert.equal(
    (await db.query("SELECT state FROM mail_job WHERE id=$1", [failedId]))
      .rows[0].state,
    "sent",
  );
  check(
    "private firm logos and durable email failure/backoff/manual retry work with real services",
  );
  for (const path of [
    web + "/compliance",
    web + `/compliance/${filing.id}`,
    web + "/compliance?view=list",
    web + "/billing",
    web + `/billing/${inv.id}`,
    web + "/automations",
    web + "/automations?view=deliveries",
    web + "/notifications",
    web + "/settings",
    web + "/reports",
    web + "/reports?view=collections",
    web + `/clients/${client.id}/billing`,
    web + `/clients/${client.id}/compliance`,
  ]) {
    const response = await fetch(origin + path, {
      headers: { Cookie: owner.cookies.header() },
      redirect: "manual",
    });
    assert.equal(response.status, 200, `Page failed ${path}`);
    const html = await response.text();
    assert.equal(html.includes('"tokenHash"'), false);
    assert.equal(html.includes('"logoKey"'), false);
    assert.equal(html.includes(owner.cookies.header()), false);
  }
  const ownerExport = await fetch(
    origin + base + "/reports/export?view=collections",
    { headers: { Cookie: owner.cookies.header() } },
  );
  assert.equal(ownerExport.status, 200);
  assert.ok((await ownerExport.text()).includes(inv.number));
  assert.equal(
    (
      await fetch(origin + base + "/reports/export?view=collections", {
        headers: { Cookie: employee.cookies.header() },
      })
    ).status,
    403,
  );
  const employeeSearch = await fetch(origin + base + "/search?q=CA%20fixture", {
    headers: { Cookie: employee.cookies.header() },
  });
  assert.equal(employeeSearch.status, 200);
  const employeeMatches = await employeeSearch.json();
  assert.ok(employeeMatches.records.length > 0);
  assert.equal(
    employeeMatches.records.some((record) => record.kind === "invoice"),
    false,
  );
  assert.equal(
    employeeSearch.headers.get("cache-control"),
    "private, no-store",
  );
  const searchPath = base + "/search?q=CA%20fixture";
  assert.equal((await api("GET", searchPath)).response.status, 401);
  assert.equal(
    (await api("GET", searchPath, undefined, foreign)).response.status,
    404,
  );
  const shortQuery = await ok("GET", base + "/search?q=x", undefined, owner);
  assert.equal(shortQuery.total, 0);
  const bulk = Array.from({ length: 25 }, (_, i) => ({
    id: randomUUID(),
    requestId: randomUUID(),
    name: `Search pagination fixture ${String(i).padStart(2, "0")}`,
  }));
  for (const row of bulk)
    await db.query(
      "INSERT INTO client(id,firm_id,request_id,name,kind,created_by) VALUES($1,$2,$3,$4,'business',$5)",
      [row.id, firmId, row.requestId, row.name, owner.id],
    );
  const firstPage = await ok(
    "GET",
    base + "/search?q=Search%20pagination%20fixture",
    undefined,
    owner,
  );
  const secondPage = await ok(
    "GET",
    base + "/search?q=Search%20pagination%20fixture&page=2",
    undefined,
    owner,
  );
  assert.equal(firstPage.total, 25);
  assert.equal(firstPage.records.length, 20);
  assert.equal(secondPage.records.length, 5);
  assert.equal(
    new Set(
      [...firstPage.records, ...secondPage.records].map((record) => record.id),
    ).size,
    25,
  );
  assert.equal(
    (
      await ok(
        "GET",
        base + "/search?q=Search%20pagination%20fixture",
        undefined,
        employee,
      )
    ).total,
    0,
  );
  check(
    "global search returns private paginated records and respects firm, role and assignment access",
  );
  await db.query(
    "DELETE FROM client_assignment WHERE firm_id=$1 AND client_id=$2 AND user_id=$3",
    [firmId, client.id, employee.id],
  );
  const notificationsPage = await fetch(origin + web + "/notifications", {
    headers: { Cookie: employee.cookies.header() },
  });
  assert.equal(
    (await notificationsPage.text()).includes("CA fixture work"),
    false,
  );
  check(
    "all CA pages render and reports/search/notifications preserve role and revoked-assignment boundaries",
  );
  console.log(`CA completion integration checks passed: ${passed}.`);
} catch (error) {
  console.error(`CA completion check failed: ${error.stack}`);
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
      const logos = await db.query(
        "SELECT logo_key FROM firm_preferences WHERE firm_id IN(SELECT id FROM firm WHERE created_by=ANY($1::text[])) AND logo_key IS NOT NULL",
        [ids],
      );
      if (logos.rows.length) {
        const s3 = new S3Client({
          endpoint: process.env.S3_ENDPOINT,
          region: process.env.S3_REGION,
          forcePathStyle: true,
          credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY_ID,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
          },
        });
        for (const row of logos.rows)
          await s3.send(
            new DeleteObjectCommand({
              Bucket: process.env.S3_BUCKET,
              Key: row.logo_key,
            }),
          );
        s3.destroy();
      }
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
          `qudio:operations:${id}`,
        ]),
      ]);
      await db.query(
        'DELETE FROM "user" WHERE id=ANY($1::text[]) AND email=ANY($2::text[])',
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
    }
    if (messages.size)
      await fetch("http://127.0.0.1:8025/api/v1/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ IDs: [...messages] }),
      });
  } catch {
    console.error("CA fixture cleanup did not finish.");
    process.exitCode = 1;
  }
  await db.end();
}
