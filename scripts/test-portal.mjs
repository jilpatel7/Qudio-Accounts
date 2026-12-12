import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { findEmailLink } from "./lib/auth-test-helpers.mjs";
import {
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
  cleanup,
} from "./lib/portal-fixtures.mjs";
let passed = 0;
const check = (label) => {
  passed++;
  console.log(`PASS ${label}`);
};
try {
  await db.connect();
  const owner = await person("Portal fixture owner", true),
    contact = identity(),
    stranger = await person("Other client contact");
  const firmId = (
    await ok(
      "POST",
      "/api/firm/onboarding",
      { name: "Portal fixture firm", practiceType: "team" },
      owner,
    )
  ).firm.id;
  const base = `/api/firm/${firmId}`;
  const client = (
    await ok(
      "POST",
      `${base}/clients`,
      {
        name: "Portal fixture business",
        address: "Client billing address",
        kind: "business",
        requestId: randomUUID(),
      },
      owner,
    )
  ).client;
  const other = (
    await ok(
      "POST",
      `${base}/clients`,
      {
        name: "Private other business",
        kind: "business",
        requestId: randomUUID(),
      },
      owner,
    )
  ).client;
  const portal = `/api/portal/${firmId}/${client.id}`,
    web = `/portal/${firmId}/${client.id}`;
  const savedContact = (
    await ok(
      "POST",
      `${base}/clients/${client.id}/contacts`,
      { name: "Invited contact", email: contact.email },
      owner,
    )
  ).contact;
  const invitation = await ok(
    "POST",
    `${base}/invitations`,
    { kind: "client", clientId: client.id, email: contact.email },
    owner,
  );
  await worker(firmId);
  const invitationURL = await findEmailLink({
    origin,
    email: contact.email,
    subject: "Your Qudio Accounts client invitation",
    messages,
  });
  const token = invitationURL.pathname.split("/").at(-1);
  assert.equal(
    (await page(invitationURL.pathname, contact)).response.status,
    200,
  );
  await ok("POST", "/api/invitations/context", { token }, contact);
  assert.equal((await page("/portal/register", contact)).response.status, 200);
  await person("Invited contact", false, contact);
  assert.equal(
    (await page("/app", contact)).response.headers.get("location"),
    `/invitations/${token}`,
  );
  assert.equal(
    (await api("GET", portal, undefined, contact)).response.status,
    404,
  );
  assert.equal(
    (await api("POST", "/api/invitations/accept", { token }, stranger)).response
      .status,
    404,
  );
  const accepted = await ok(
    "POST",
    "/api/invitations/accept",
    { token },
    contact,
  );
  assert.equal(accepted.kind, "client");
  assert.equal(
    (
      await db.query("select count(*)::int n from member where user_id=$1", [
        contact.id,
      ])
    ).rows[0].n,
    0,
  );
  assert.equal(
    (await page("/app", contact)).response.headers.get("location"),
    "/portal",
  );
  assert.equal(
    (await api("GET", portal, undefined, stranger)).response.status,
    404,
  );
  assert.equal(
    (await api("GET", `/api/portal/${firmId}/${other.id}`, undefined, contact))
      .response.status,
    404,
  );
  assert.equal(
    (await api("GET", `${base}/clients`, undefined, contact)).response.status,
    403,
  );
  check(
    "verified password login and explicit invitation acceptance grant client-only access without staff MFA",
  );

  const engagement = (
    await ok(
      "POST",
      `${base}/engagements`,
      {
        clientId: client.id,
        name: "Accounting",
        category: "accounting",
        cadence: "monthly",
        startsOn: "2026-11-01",
        requestId: randomUUID(),
      },
      owner,
    )
  ).engagement;
  const work = (
    await ok(
      "POST",
      `${base}/work`,
      {
        engagementId: engagement.id,
        title: "PRIVATE STAFF TITLE",
        internalNotes: "PRIVATE STAFF NOTES",
        period: "November 2026",
        requestId: randomUUID(),
      },
      owner,
    )
  ).work;
  const request = (
    await ok(
      "POST",
      `${base}/work/${work.id}/requests`,
      {
        title: "PRIVATE REQUEST TITLE",
        instructions: "PRIVATE REQUEST INSTRUCTIONS",
        minimumFiles: 1,
        requestId: randomUUID(),
      },
      owner,
    )
  ).request;
  assert.equal(
    (await ok("GET", portal + "/work", undefined, contact)).total,
    0,
  );
  const share = (
    kind,
    resourceId,
    title,
    version = 0,
    summary = "Client-facing description",
    action = "publish",
    publicDate = "2026-12-20",
  ) =>
    ok(
      "POST",
      base + "/portal",
      {
        kind,
        resourceId,
        clientId: client.id,
        title,
        summary,
        version,
        action,
        publicStatus: "waiting_for_you",
        publicDate,
      },
      owner,
    );
  let workShare = await share("work", work.id, "Monthly accounts");
  let requestShare = await share("request", request.id, "Bank statements");
  const initialSummary = await ok("GET", portal, undefined, contact);
  assert.equal(
    initialSummary.requests,
    1,
    "Published open requests appear in overview counts",
  );
  assert.equal(
    initialSummary.work,
    1,
    "Published work appears in overview counts",
  );
  const list = await ok("GET", portal + "/work", undefined, contact);
  assert.equal(list.total, 1);
  assert.doesNotMatch(
    JSON.stringify(list),
    /PRIVATE STAFF|internalNotes|assigneeId|reviewerId|targetDate/,
  );
  const detail = await ok(
    "GET",
    portal + `/requests/${request.id}`,
    undefined,
    contact,
  );
  assert.equal(detail.request.title, "Bank statements");
  assert.doesNotMatch(JSON.stringify(detail), /PRIVATE REQUEST/);
  assert.equal(Object.hasOwn(detail.request, "workStatus"), false);
  const concurrentSharing = await Promise.all(
    [1, 2].map(() =>
      api(
        "POST",
        base + "/portal",
        {
          kind: "work",
          resourceId: work.id,
          clientId: client.id,
          title: "Monthly accounts",
          summary: "Client-facing description",
          publicStatus: "waiting_for_you",
          version: workShare.version,
          action: "publish",
        },
        owner,
      ),
    ),
  );
  assert.deepEqual(
    concurrentSharing.map((r) => r.response.status).sort(),
    [200, 409],
  );
  workShare = concurrentSharing.find((r) => r.response.status === 200).json;
  assert.equal(
    (
      await api(
        "POST",
        base + "/portal",
        {
          kind: "work",
          resourceId: work.id,
          clientId: client.id,
          version: workShare.version,
          title: "Unauthorized",
          action: "publish",
        },
        contact,
      )
    ).response.status,
    403,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + "/portal",
        {
          kind: "work",
          resourceId: work.id,
          clientId: other.id,
          version: 0,
          title: "Wrong business",
          action: "publish",
        },
        owner,
      )
    ).response.status,
    404,
  );
  await assert.rejects(
    db.query("update portal_publication set client_id=$1 where work_id=$2", [
      other.id,
      work.id,
    ]),
    (error) => error.code === "23503",
  );
  check(
    "explicit publication hides existing private records and enforces tenant constraints and safe response fields",
  );

  const uploadPath = portal + `/requests/${request.id}/upload`,
    uploadKey = randomUUID();
  let sent = await upload(uploadPath, contact, { key: uploadKey });
  assert.equal(sent.response.status, 200, JSON.stringify(sent.json));
  assert.equal(
    (await upload(uploadPath, contact, { key: uploadKey })).json.documentId,
    sent.json.documentId,
  );
  const documentId = sent.json.documentId;
  let files = await ok("GET", portal + "/documents", undefined, contact),
    versionId = files.records[0].id;
  assert.equal(files.records[0].reviewStatus, "pending");
  assert.equal((await upload(uploadPath, stranger)).response.status, 404);
  assert.equal(
    (await upload(uploadPath, contact, { contents: "Not a PDF" })).response
      .status,
    400,
  );
  assert.equal(
    (await upload(uploadPath, contact, { documentId, expectedVersion: 1 }))
      .response.status,
    409,
  );
  const version = (
    await db.query("select version from document_version where id=$1", [
      versionId,
    ])
  ).rows[0].version;
  await ok(
    "POST",
    `${base}/documents/files/${documentId}/versions/${versionId}/review`,
    {
      version,
      reviewStatus: "replacement_requested",
      reviewReason: "PRIVATE REVIEW REASON",
    },
    owner,
  );
  files = await ok("GET", portal + "/documents", undefined, contact);
  assert.doesNotMatch(JSON.stringify(files), /PRIVATE REVIEW/);
  await share(
    "version",
    versionId,
    "Statement feedback",
    0,
    "Please include all pages.",
  );
  files = await ok("GET", portal + "/documents", undefined, contact);
  assert.equal(files.records[0].feedback, "Please include all pages.");
  const replacements = await Promise.all([
    upload(uploadPath, contact, { documentId, expectedVersion: 1 }),
    upload(uploadPath, contact, { documentId, expectedVersion: 1 }),
  ]);
  assert.deepEqual(
    replacements.map((r) => r.response.status).sort(),
    [200, 409],
  );
  files = await ok("GET", portal + "/documents", undefined, contact);
  assert.equal(files.total, 2);
  assert.equal(
    (await ok("GET", portal, undefined, contact)).documents,
    files.total,
    "Overview documents match the authorized version list",
  );
  const downloadable = await fetch(
    origin + portal + `/files/${versionId}/download`,
    { headers: { Cookie: contact.cookies.header() } },
  );
  assert.equal(downloadable.status, 200);
  assert.match(await downloadable.text(), /Portal fixture/);
  assert.match(downloadable.headers.get("cache-control"), /no-store/);
  assert.equal(
    (
      await api(
        "GET",
        portal + `/files/${versionId}/download`,
        undefined,
        stranger,
      )
    ).response.status,
    404,
  );
  check(
    "real private uploads, idempotency, explicit feedback, replacement races and authorized downloads",
  );

  const deliverable = await upload(base + `/work/${work.id}/files`, owner, {
    name: "deliverable.pdf",
  });
  assert.equal(deliverable.response.status, 200);
  const released = (
    await db.query("select id from document_version where document_id=$1", [
      deliverable.json.documentId,
    ])
  ).rows[0].id;
  assert.equal(
    (
      await api(
        "GET",
        portal + `/files/${released}/download`,
        undefined,
        contact,
      )
    ).response.status,
    404,
  );
  const release = await share("version", released, "Completed accounts");
  const newer = await upload(base + `/work/${work.id}/files`, owner, {
    documentId: deliverable.json.documentId,
    contents: "%PDF-1.7\nPRIVATE NEW VERSION",
  });
  assert.equal(newer.response.status, 200);
  const hiddenVersion = (
    await db.query(
      "select id from document_version where document_id=$1 and ordinal=2",
      [deliverable.json.documentId],
    )
  ).rows[0].id;
  assert.equal(
    (
      await api(
        "GET",
        portal + `/files/${hiddenVersion}/download`,
        undefined,
        contact,
      )
    ).response.status,
    404,
  );
  await share(
    "version",
    released,
    "Completed accounts",
    release.version,
    "",
    "withdraw",
  );
  assert.equal(
    (
      await api(
        "GET",
        portal + `/files/${released}/download`,
        undefined,
        contact,
      )
    ).response.status,
    404,
  );
  requestShare = await share(
    "request",
    request.id,
    "Bank statements",
    requestShare.version,
    "",
    "withdraw",
  );
  assert.equal(
    (
      await api(
        "GET",
        portal + `/files/${versionId}/download`,
        undefined,
        contact,
      )
    ).response.status,
    404,
  );
  assert.equal((await upload(uploadPath, contact)).response.status, 404);
  requestShare = await share(
    "request",
    request.id,
    "Bank statements",
    requestShare.version,
  );
  check(
    "deliverables release exact versions and withdrawal immediately suppresses supporting-file access",
  );

  await ok(
    "PATCH",
    base + "/preferences",
    {
      version: 1,
      legalName: "Portal Firm Legal",
      address: "Firm address",
      email: owner.email,
      invoicePrefix: "INV",
      timeZone: "Asia/Kolkata",
      reminderDays: 3,
      emailReminders: false,
      inAppReminders: true,
    },
    owner,
  );
  let inv = await ok(
    "POST",
    base + "/billing",
    {
      clientId: client.id,
      issuedOn: "2026-12-01",
      dueDate: "2026-12-20",
      taxMode: "none",
      lines: [
        {
          description: "Professional fees",
          quantity: "1",
          rate: "1000",
          discountRate: "0",
          taxRate: "0",
        },
      ],
      requestId: randomUUID(),
    },
    owner,
  );
  assert.equal(
    (
      await api(
        "POST",
        base + "/portal",
        {
          kind: "invoice",
          resourceId: inv.id,
          clientId: client.id,
          title: "Draft",
          action: "publish",
          version: 0,
        },
        owner,
      )
    ).response.status,
    409,
  );
  inv = await ok(
    "POST",
    base + `/billing/${inv.id}/status`,
    { action: "issue", version: inv.version },
    owner,
  );
  await share("invoice", inv.id, inv.number);
  let bill = await ok("GET", portal + `/billing/${inv.id}`, undefined, contact);
  assert.equal(bill.record.total, 100000);
  assert.equal(
    (
      await api(
        "POST",
        base + `/billing/${inv.id}/payments`,
        { amount: "100", version: inv.version },
        contact,
      )
    ).response.status,
    403,
  );
  const receipt = await ok(
    "POST",
    base + `/billing/${inv.id}/payments`,
    {
      amount: "100",
      paidOn: "2026-12-10",
      method: "bank",
      reference: "PUBLIC?",
      notes: "PRIVATE PAYMENT NOTE",
      requestId: randomUUID(),
      version: inv.version,
    },
    owner,
  );
  bill = await ok("GET", portal + `/billing/${inv.id}`, undefined, contact);
  assert.equal(bill.record.paid, 10000);
  assert.doesNotMatch(JSON.stringify(bill), /PRIVATE PAYMENT|PUBLIC\?/);
  await ok(
    "POST",
    base + `/billing/${inv.id}/payments/${receipt.id}/reverse`,
    { version: receipt.version, reason: "PRIVATE REVERSAL" },
    owner,
  );
  assert.equal(
    (await ok("GET", portal + `/billing/${inv.id}`, undefined, contact)).record
      .paid,
    0,
  );
  check(
    "published issued invoices show real receipts/reversals and reject financial mutations and private notes",
  );

  const notifications = await ok(
    "GET",
    portal + "/notifications",
    undefined,
    contact,
  );
  assert.ok(notifications.total > 0);
  await ok(
    "POST",
    portal + `/notifications/${notifications.records[0].id}/read`,
    {},
    contact,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mail_job where firm_id=$1 and kind='portal_update'",
        [firmId],
      )
    ).rows[0].n,
    0,
  );
  await ok("POST", portal + "/preferences", { emailUpdates: true }, contact);
  workShare = await share(
    "work",
    work.id,
    "Monthly accounts",
    workShare.version,
    "A new update",
  );
  await worker(firmId);
  await findEmailLink({
    origin,
    email: contact.email,
    subject: "An update in your Qudio client space",
    messages,
  });
  workShare = await share(
    "work",
    work.id,
    "Monthly accounts",
    workShare.version,
    "An obsolete update",
  );
  await share(
    "work",
    work.id,
    "Monthly accounts",
    workShare.version,
    "",
    "withdraw",
  );
  await worker(firmId);
  assert.ok(
    (
      await db.query(
        "select count(*)::int n from mail_job where firm_id=$1 and kind='portal_update' and state='cancelled'",
        [firmId],
      )
    ).rows[0].n > 0,
  );
  check(
    "scoped notification inbox, read state, opt-in email delivery and cancellation after withdrawal",
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  requestShare = await share(
    "request",
    request.id,
    "Bank statements",
    requestShare.version,
    "Client-facing description",
    "publish",
    today,
  );
  await worker(firmId);
  await worker(firmId);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mail_job where firm_id=$1 and kind='portal_due' and entity_id=$2",
        [firmId, requestShare.id],
      )
    ).rows[0].n,
    1,
  );
  await findEmailLink({
    origin,
    email: contact.email,
    subject: "A reminder from your Qudio client space",
    messages,
  });
  check(
    "opt-in due reminders are delivered and deduplicated across worker restarts",
  );

  for (const path of [
    web,
    web + "/requests",
    web + `/requests/${request.id}`,
    web + "/documents",
    web + "/billing",
    web + `/billing/${inv.id}`,
    web + "/notifications",
  ]) {
    const rendered = await page(path, contact);
    assert.equal(rendered.response.status, 200, path);
    assert.doesNotMatch(
      rendered.html,
      /PRIVATE STAFF NOTES|PRIVATE REVIEW REASON|PRIVATE PAYMENT NOTE/,
    );
  }
  for (const path of [
    `/firm/${firmId}/work/${work.id}`,
    `/firm/${firmId}/documents/requests/${request.id}`,
    `/firm/${firmId}/documents/files/${documentId}`,
    `/firm/${firmId}/billing/${inv.id}`,
  ])
    assert.equal((await page(path, owner)).response.status, 200, path);
  assert.equal(
    (
      await api(
        "POST",
        portal + "/preferences",
        { emailUpdates: true },
        contact,
        { Origin: "https://evil.example" },
      )
    ).response.status,
    403,
  );
  check(
    "real portal and CA pages render, payloads exclude private fields, and mutation origin checks hold",
  );
  if (process.argv.includes("--browser")) {
    assert.equal(
      (await ok("GET", portal, undefined, contact)).requests,
      1,
      "Open request count survives uploads and worker cycles",
    );
    const { verifyPortalBrowser } = await import("./lib/portal-browser.mjs");
    await verifyPortalBrowser({
      origin,
      email: contact.email,
      password: contact.password,
      web,
      requestId: request.id,
      invoiceId: inv.id,
    });
    check(
      "real mobile/desktop browser layout, keyboard focus, hydrated file upload and invoice PDF printing",
    );
  }

  // Add a second business and a mixed staff/client identity without granting staff proofs to clients.
  const otherContact = (
    await ok(
      "POST",
      `${base}/clients/${other.id}/contacts`,
      { name: "Invited contact", email: contact.email },
      owner,
    )
  ).contact;
  await db.query(
    "insert into client_access_grant(id,firm_id,client_id,user_id,email) values($1,$2,$3,$4,$5)",
    [randomUUID(), firmId, other.id, contact.id, contact.email],
  );
  assert.equal((await page("/portal", contact)).response.status, 200);
  await db.query(
    "insert into client_access_grant(id,firm_id,client_id,user_id,email) values($1,$2,$3,$4,$5)",
    [randomUUID(), firmId, client.id, owner.id, owner.email],
  );
  await ok(
    "POST",
    `${base}/clients/${client.id}/contacts`,
    { name: "Mixed owner", email: owner.email },
    owner,
  );
  assert.equal((await page("/app", owner)).response.status, 200);
  const archived = (
    await ok(
      "POST",
      `${base}/clients/${client.id}/archive`,
      { version: client.version, archived: true },
      owner,
    )
  ).client;
  assert.equal(
    (await api("GET", portal, undefined, contact)).response.status,
    404,
  );
  assert.equal((await upload(uploadPath, contact)).response.status, 404);
  await ok(
    "POST",
    `${base}/clients/${client.id}/archive`,
    { version: archived.version, archived: false },
    owner,
  );
  assert.equal(
    (await api("GET", portal, undefined, contact)).response.status,
    200,
  );
  const changedContact = (
    await ok(
      "PATCH",
      `${base}/clients/${other.id}/contacts/${otherContact.id}`,
      {
        version: otherContact.version,
        name: otherContact.name,
        email: `changed-${randomUUID()}@example.test`,
        isPrimary: true,
      },
      owner,
    )
  ).contact;
  assert.equal(
    (await api("GET", `/api/portal/${firmId}/${other.id}`, undefined, contact))
      .response.status,
    404,
  );
  await ok(
    "PATCH",
    `${base}/clients/${other.id}/contacts/${otherContact.id}`,
    {
      version: changedContact.version,
      name: otherContact.name,
      email: contact.email,
      isPrimary: true,
    },
    owner,
  );
  assert.equal(
    (await api("GET", `/api/portal/${firmId}/${other.id}`, undefined, contact))
      .response.status,
    404,
  );
  check(
    "archiving blocks existing sessions and restoring a changed contact email does not restore grants",
  );
  const grants = await db.query(
    "select id,version from client_access_grant where user_id=$1 and client_id=$2",
    [contact.id, client.id],
  );
  await ok(
    "POST",
    `${base}/client-grants/${grants.rows[0].id}`,
    { version: grants.rows[0].version },
    owner,
  );
  assert.equal(
    (await api("GET", portal, undefined, contact)).response.status,
    404,
  );
  assert.equal(
    (
      await api(
        "GET",
        portal + `/files/${versionId}/download`,
        undefined,
        contact,
      )
    ).response.status,
    404,
  );
  // Reactivate only this test fixture to exercise contact deletion against an active grant.
  await db.query("update client_access_grant set revoked_at=null where id=$1", [
    grants.rows[0].id,
  ]);
  assert.equal(
    (await api("GET", portal, undefined, contact)).response.status,
    200,
  );
  await ok(
    "DELETE",
    `${base}/clients/${client.id}/contacts/${savedContact.id}`,
    { version: savedContact.version },
    owner,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from client_access_grant where client_id=$1 and user_id=$2 and revoked_at is null",
        [client.id, contact.id],
      )
    ).rows[0].n,
    0,
  );
  await ok("POST", "/api/auth/sign-out", {}, contact);
  assert.equal(
    (await api("GET", portal, undefined, contact)).response.status,
    401,
  );
  check(
    "multi-business/mixed-role routing, immediate grant/contact revocation and logout",
  );
  console.log(`${passed} portal integration scenarios passed.`);
} finally {
  await cleanup();
}
