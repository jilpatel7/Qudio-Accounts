import { execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  S3Client,
  DeleteObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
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
  throw Error("Operations checks require local development services.");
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
    email: `qudio-operations-test-${randomUUID()}@example.test`,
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

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
});
async function ok(method, path, body, account) {
  const result = await api(method, path, body, account);
  assert.equal(result.response.status, 200, JSON.stringify(result.json));
  return result.json;
}
async function upload(
  path,
  account,
  {
    requestId,
    documentId,
    nonce = randomUUID(),
    name = "statement.pdf",
    contents = "%PDF-1.7\nQudio integration fixture",
  } = {},
) {
  const form = new FormData();
  form.set("file", new File([contents], name));
  form.set("kind", requestId ? "support" : "deliverable");
  form.set("requestKey", nonce);
  if (requestId) form.set("requestId", requestId);
  if (documentId) form.set("documentId", documentId);
  const response = await fetch(origin + path, {
    method: "POST",
    headers: { Origin: origin, Cookie: account.cookies.header() },
    body: form,
  });
  return { response, json: await response.json() };
}
try {
  await db.connect();
  const owner = await person("Operations owner"),
    foreign = await person("Other firm owner"),
    employee = await person("Work preparer");
  const firmId = await firm(owner, "Operations integration firm"),
    foreignFirm = await firm(foreign, "Other operations firm"),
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
        name: "Operations fixture client",
        kind: "business",
        requestId: randomUUID(),
      },
      owner,
    )
  ).client;
  const engagementInput = {
    clientId: client.id,
    name: "Monthly accounting",
    category: "accounting",
    cadence: "monthly",
    startsOn: "2026-11-01",
    description: "Integration scope",
    requestId: randomUUID(),
  };
  assert.equal((await api("GET", base + "/engagements")).response.status, 401);
  assert.equal(
    (await api("POST", base + "/engagements", engagementInput, employee))
      .response.status,
    404,
  );
  const engagement = (
    await ok("POST", base + "/engagements", engagementInput, owner)
  ).engagement;
  assert.equal(
    (await ok("POST", base + "/engagements", engagementInput, owner)).engagement
      .id,
    engagement.id,
  );
  assert.equal(
    (await api("GET", base + "/engagements", undefined, foreign)).response
      .status,
    404,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + "/engagements",
        { ...engagementInput, name: "Changed" },
        owner,
      )
    ).response.status,
    409,
  );
  check("engagement creation is tenant-scoped and idempotent");
  const workInput = {
    engagementId: engagement.id,
    title: "Prepare monthly accounts",
    period: "November 2026",
    targetDate: "2026-11-20",
    statutoryDate: "2026-12-20",
    priority: "high",
    assigneeId: employee.id,
    reviewerId: owner.id,
    requestId: randomUUID(),
  };
  assert.equal(
    (await api("POST", base + "/work", workInput, owner)).response.status,
    400,
  );
  await ok(
    "PUT",
    base + `/clients/${client.id}/assignments`,
    { version: client.version, userIds: [employee.id] },
    owner,
  );
  let work = (await ok("POST", base + "/work", workInput, owner)).work;
  assert.equal(
    (await ok("POST", base + "/work", workInput, owner)).work.id,
    work.id,
  );
  assert.equal((await ok("GET", base + "/work", undefined, employee)).total, 1);
  assert.equal(
    (
      await api(
        "PATCH",
        base + `/work/${work.id}`,
        { ...workInput, title: "Self promote", version: work.version },
        employee,
      )
    ).response.status,
    403,
  );
  check(
    "work assignment requires client access and employees cannot change ownership",
  );
  const change = async (status, account = owner, version = work.version) => {
    const result = await ok(
      "POST",
      base + `/work/${work.id}/status`,
      { status, version },
      account,
    );
    work = result.record;
  };
  assert.equal(
    (
      await api(
        "POST",
        base + `/work/${work.id}/status`,
        { status: "completed", version: work.version },
        owner,
      )
    ).response.status,
    409,
  );
  await change("in_progress", employee);
  assert.equal(
    (
      await api(
        "POST",
        base + `/work/${work.id}/status`,
        { status: "completed", version: work.version },
        owner,
      )
    ).json.code,
    "REVIEW_REQUIRED",
  );
  assert.equal(
    (
      await api(
        "POST",
        base + `/work/${work.id}/status`,
        { status: "blocked", version: 1 },
        employee,
      )
    ).response.status,
    409,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + `/engagements/${engagement.id}/status`,
        { status: "closed", version: 1 },
        owner,
      )
    ).response.status,
    409,
  );
  const requestInput = {
    title: "Bank statements",
    instructions: "All accounts for November",
    minimumFiles: 1,
    required: true,
    requestId: randomUUID(),
  };
  let request = (
    await ok("POST", base + `/work/${work.id}/requests`, requestInput, employee)
  ).request;
  assert.equal(
    (
      await ok(
        "POST",
        base + `/work/${work.id}/requests`,
        requestInput,
        employee,
      )
    ).request.id,
    request.id,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + `/documents/requests/${request.id}/status`,
        { status: "closed", version: 1 },
        owner,
      )
    ).response.status,
    409,
  );
  await change("in_review", employee);
  assert.equal(
    (
      await api(
        "POST",
        base + `/work/${work.id}/status`,
        { status: "completed", version: work.version },
        employee,
      )
    ).response.status,
    403,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + `/work/${work.id}/status`,
        { status: "completed", version: work.version },
        owner,
      )
    ).response.status,
    409,
  );
  check(
    "status transitions reject stale saves, self-approval and incomplete required requests",
  );
  const filePath = base + `/work/${work.id}/files`,
    nonce = randomUUID();
  assert.equal(
    (
      await upload(filePath, employee, {
        requestId: request.id,
        name: "fake.pdf",
        contents: "not a PDF",
      })
    ).response.status,
    400,
  );
  assert.equal(
    (await upload(filePath, foreign, { requestId: request.id })).response
      .status,
    404,
  );
  const uploaded = await upload(filePath, employee, {
    requestId: request.id,
    nonce,
  });
  assert.equal(uploaded.response.status, 200, JSON.stringify(uploaded.json));
  const documentId = uploaded.json.documentId;
  assert.equal(
    (await upload(filePath, employee, { requestId: request.id, nonce })).json
      .documentId,
    documentId,
  );
  let files = await ok(
      "GET",
      base + `/documents/files?requestId=${request.id}`,
      undefined,
      employee,
    ),
    file = files.records[0];
  assert.equal(files.total, 1);
  assert.equal(file.ordinal, 1);
  assert.equal(file.reviewStatus, "pending");
  assert.equal(JSON.stringify(files).includes("storageKey"), false);
  assert.equal(JSON.stringify(files).includes("storage_key"), false);
  const reviewPath =
    base + `/documents/files/${documentId}/versions/${file.versionId}/review`;
  assert.equal(
    (
      await api(
        "POST",
        reviewPath,
        { version: 1, reviewStatus: "accepted" },
        employee,
      )
    ).response.status,
    403,
  );
  assert.equal(
    (
      await api(
        "POST",
        reviewPath,
        { version: 1, reviewStatus: "replacement_requested" },
        owner,
      )
    ).response.status,
    400,
  );
  await ok(
    "POST",
    reviewPath,
    {
      version: 1,
      reviewStatus: "replacement_requested",
      reviewReason: "Include the closing balance.",
    },
    owner,
  );
  assert.equal(
    (
      await api(
        "POST",
        reviewPath,
        { version: 1, reviewStatus: "accepted" },
        owner,
      )
    ).response.status,
    409,
  );
  const replaced = await upload(filePath, employee, {
    requestId: request.id,
    documentId,
    contents: "%PDF-1.7\nUpdated closing balance",
  });
  assert.equal(replaced.response.status, 200, JSON.stringify(replaced.json));
  files = await ok(
    "GET",
    base + `/documents/files?requestId=${request.id}`,
    undefined,
    owner,
  );
  file = files.records[0];
  assert.equal(file.ordinal, 2);
  assert.equal(file.reviewStatus, "pending");
  assert.equal(
    (
      await api(
        "POST",
        reviewPath,
        { version: 2, reviewStatus: "accepted" },
        owner,
      )
    ).response.status,
    409,
  );
  await ok(
    "POST",
    base + `/documents/files/${documentId}/versions/${file.versionId}/review`,
    { version: 1, reviewStatus: "accepted" },
    owner,
  );
  request = (
    await ok(
      "POST",
      base + `/documents/requests/${request.id}/status`,
      { status: "closed", version: request.version },
      owner,
    )
  ).record;
  assert.equal(
    (await upload(filePath, employee, { requestId: request.id })).response
      .status,
    409,
  );
  check(
    "private uploads preserve versions and require the latest file to pass review before closure",
  );

  const race = await Promise.all(
    ["First handover note", "Second handover note"].map((internalNotes) =>
      api(
        "PATCH",
        base + `/work/${work.id}/notes`,
        { version: work.version, internalNotes },
        owner,
      ),
    ),
  );
  assert.deepEqual(race.map((r) => r.response.status).sort(), [200, 409]);
  work = race.find((r) => r.response.status === 200).json.record;
  assert.equal(
    (
      await api("POST", base + "/work", workInput, owner, {
        Origin: "https://untrusted.example",
      })
    ).response.status,
    403,
  );
  const oversized = await fetch(origin + base + "/work", {
    method: "POST",
    headers: {
      Cookie: owner.cookies.header(),
      Origin: origin,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ internalNotes: "x".repeat(17000) }),
  });
  assert.equal(oversized.status, 413);
  check(
    "concurrent changes reject stale writes and mutations enforce origin/body limits",
  );
  const download =
    base + `/documents/files/${documentId}/versions/${file.versionId}/download`;
  const getDownload = (account) =>
    fetch(origin + download, {
      headers: account ? { Cookie: account.cookies.header() } : {},
      redirect: "manual",
    });
  assert.equal((await getDownload()).status, 401);
  assert.equal((await getDownload(foreign)).status, 404);
  const bytes = await getDownload(employee);
  assert.equal(bytes.status, 200);
  assert.equal(bytes.headers.get("cache-control"), "private, no-store");
  assert.match(bytes.headers.get("content-disposition"), /^attachment/);
  assert.equal(await bytes.text(), "%PDF-1.7\nUpdated closing balance");
  await change("completed", owner);
  const final = await upload(filePath, owner, { name: "acknowledgement.pdf" });
  assert.equal(final.response.status, 200);
  assert.equal(
    (await upload(filePath, employee, { name: "extra.pdf" })).response.status,
    409,
  );
  check(
    "downloads reauthorize membership and final deliverables can be retained after completion",
  );
  const closed = (
    await ok(
      "POST",
      base + `/engagements/${engagement.id}/status`,
      { status: "closed", version: 1 },
      owner,
    )
  ).record;
  assert.equal(
    (
      await api(
        "POST",
        base + "/work",
        { ...workInput, requestId: randomUUID() },
        owner,
      )
    ).response.status,
    409,
  );
  await ok(
    "POST",
    base + `/engagements/${engagement.id}/status`,
    { status: "active", version: closed.version },
    owner,
  );
  for (let index = 0; index < 20; index++)
    await ok(
      "POST",
      base + "/work",
      {
        ...workInput,
        title: `Unassigned work ${index}`,
        assigneeId: null,
        reviewerId: null,
        requestId: randomUUID(),
      },
      owner,
    );
  const firstPage = await ok("GET", base + "/work", undefined, owner),
    secondPage = await ok("GET", base + "/work?page=2", undefined, owner);
  assert.equal(firstPage.records.length, 20);
  assert.equal(secondPage.records.length, 1);
  assert.equal(secondPage.total, 21);
  assert.equal(
    new Set([...firstPage.records, ...secondPage.records].map((r) => r.id))
      .size,
    21,
  );
  assert.equal((await ok("GET", base + "/work", undefined, employee)).total, 1);
  assert.equal(
    (await ok("GET", base + "/work?due=overdue", undefined, owner)).total,
    20,
  );
  check(
    "pagination and overdue filters preserve work visibility and completed work is excluded from overdue targets",
  );
  const abandoned = randomUUID(),
    abandonedKey = `${firmId}/fixture-cleanup/${abandoned}`;
  await db.query(
    "INSERT INTO document_upload(id,firm_id,client_id,work_id,request_key,document_id,kind,storage_key,original_name,content_type,size,checksum,state,uploaded_by,created_at) VALUES($1,$2,$3,$4,$5,$6,'deliverable',$7,'abandoned.txt','text/plain',7,'fixture','pending',$8,now()-interval '2 hours')",
    [
      abandoned,
      firmId,
      client.id,
      work.id,
      randomUUID(),
      randomUUID(),
      abandonedKey,
      owner.id,
    ],
  );
  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: abandonedKey,
      Body: "fixture",
    }),
  );
  await promisify(execFile)(
    process.execPath,
    ["scripts/storage-cleanup.mjs", "--firm", firmId],
    { timeout: 30000 },
  );
  assert.equal(
    (
      await db.query("SELECT state FROM document_upload WHERE id=$1", [
        abandoned,
      ])
    ).rows[0].state,
    "deleted",
  );
  await assert.rejects(
    s3.send(
      new HeadObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: abandonedKey,
      }),
    ),
    (e) => e.$metadata?.httpStatusCode === 404,
  );
  assert.equal((await getDownload(owner)).status, 200);
  check(
    "abandoned-upload recovery deletes unpublished bytes and preserves published file downloads",
  );

  for (const path of [
    `${web}/engagements`,
    `${web}/engagements/${engagement.id}`,
    `${web}/work`,
    `${web}/work/${work.id}`,
    `${web}/work/${work.id}?tab=deliverables`,
    `${web}/documents`,
    `${web}/documents?view=files`,
    `${web}/documents/requests/${request.id}`,
    `${web}/documents/files/${documentId}`,
    `${web}/clients/${client.id}/engagements`,
    `${web}/clients/${client.id}/work`,
    `${web}/clients/${client.id}/documents`,
    web,
  ]) {
    const response = await fetch(origin + path, {
      headers: { Cookie: owner.cookies.header() },
      redirect: "manual",
    });
    assert.equal(response.status, 200, `Page failed ${path}`);
    const html = await response.text();
    assert.equal(html.includes('"storageKey"'), false);
    assert.equal(html.includes(process.env.S3_SECRET_ACCESS_KEY), false);
  }
  check(
    "global and client views and all detail pages render with actual records",
  );
  await db.query(
    "DELETE FROM client_assignment WHERE firm_id=$1 AND client_id=$2 AND user_id=$3",
    [firmId, client.id, employee.id],
  );
  assert.equal((await getDownload(employee)).status, 404);
  assert.equal((await ok("GET", base + "/work", undefined, employee)).total, 0);
  await db.query(
    "INSERT INTO client_assignment(firm_id,client_id,user_id) VALUES($1,$2,$3)",
    [firmId, client.id, employee.id],
  );
  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    firmId,
    employee.id,
  ]);
  assert.equal((await getDownload(employee)).status, 404);
  check(
    "removing client access or firm membership revokes subsequent file downloads",
  );
  const profile = (
    await ok("GET", base + `/clients/${client.id}`, undefined, owner)
  ).client;
  await ok(
    "POST",
    base + `/clients/${client.id}/archive`,
    { version: profile.version, archived: true },
    owner,
  );
  assert.equal((await getDownload(owner)).status, 200);
  assert.equal(
    (
      await api(
        "POST",
        base + `/work/${work.id}/status`,
        { status: "in_progress", version: work.version },
        owner,
      )
    ).response.status,
    409,
  );
  assert.equal((await ok("GET", base + "/work", undefined, owner)).total, 0);
  assert.equal(
    (await ok("GET", base + `/work?clientId=${client.id}`, undefined, owner))
      .total,
    21,
  );
  check(
    "archived clients retain authorized history and block operations changes",
  );
  await assert.rejects(
    db.query(
      "INSERT INTO document_request(id,firm_id,client_id,work_id,request_id,title,created_by) VALUES($1,$2,$3,$4,$5,'Invalid cross-firm request',$6)",
      [randomUUID(), foreignFirm, client.id, work.id, randomUUID(), foreign.id],
    ),
    (e) => e.code === "23503",
  );
  check("database constraints reject cross-firm document parents");
  console.log(`Operations integration checks passed: ${passed}.`);
} catch (error) {
  console.error(`Operations integration check failed: ${error.message}`);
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
      const blobs = await db.query(
        "SELECT storage_key FROM document_upload WHERE firm_id IN (SELECT id FROM firm WHERE created_by=ANY($1::text[]))",
        [ids],
      );
      for (const row of blobs.rows)
        await s3.send(
          new DeleteObjectCommand({
            Bucket: process.env.S3_BUCKET,
            Key: row.storage_key,
          }),
        );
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
          `qudio:operations:${id}`,
          `qudio:uploads:${id}`,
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
      "Cleanup did not finish; only uniquely named operations fixtures were targeted.",
    );
    process.exitCode = 1;
  }
  await db.end();
  s3.destroy();
}
