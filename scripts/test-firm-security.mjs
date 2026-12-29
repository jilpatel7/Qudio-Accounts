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
const origin = new URL(process.env.BETTER_AUTH_URL).origin;
const databaseURL = new URL(process.env.DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(new URL(origin).hostname) ||
  !["localhost", "127.0.0.1"].includes(databaseURL.hostname) ||
  databaseURL.pathname !== "/qudio_development"
)
  throw new Error(
    "Firm security checks require local Qudio development services.",
  );
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const accounts = [],
  messages = new Set();
let passed = 0;
const api = (path, body, cookies, headers) =>
  requestAuth(origin, path, body, cookies, headers);
const firmAPI = (id, cookies) =>
  requestJSON(origin, `/api/firm/${id}`, undefined, cookies);
const createFirm = (body, cookies, headers) =>
  requestJSON(origin, "/api/firm/onboarding", body, cookies, headers);
const updateFirm = (id, body, cookies, headers) =>
  requestJSON(origin, `/api/firm/${id}`, body, cookies, headers, "PATCH");
function checked(label) {
  passed++;
  console.log(`PASS ${label}`);
}

async function register(name) {
  const account = {
    email: `qudio-firm-${randomUUID()}@example.test`,
    password: `A Qudio security test passphrase ${randomUUID()}`,
    cookies: createCookieJar(),
  };
  accounts.push(account);
  if (accounts.length === 1) {
    const forged = await api("sign-up/email", {
      name,
      email: account.email,
      password: account.password,
      twoFactorEnabled: true,
      mfaVersion: "forged",
    });
    assert.equal(
      forged.response.status,
      400,
      "Signup must reject caller-supplied private MFA fields",
    );
  }
  const response = await api("sign-up/email", {
    name,
    email: account.email,
    password: account.password,
    callbackURL: "/login?verified=1",
  });
  assert.equal(
    response.response.status,
    200,
    "Security fixture registration failed",
  );
  const found = await db.query(
    'SELECT id, two_factor_enabled FROM "user" WHERE email=$1',
    [account.email],
  );
  account.id = found.rows[0].id;
  assert.equal(
    found.rows[0].two_factor_enabled,
    false,
    "Signup must not accept a caller-supplied MFA flag",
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
      await api(
        "sign-in/email",
        {
          email: account.email,
          password: account.password,
        },
        account.cookies,
      )
    ).response.status,
    200,
  );
  return account;
}

async function startEnrollment(account, cookies = account.cookies) {
  const result = await requestJSON(
    origin,
    "/api/security/enrollment",
    {},
    cookies,
  );
  assert.equal(result.response.status, 200, "MFA enrollment did not start");
  assert.ok(result.json.totpURI && result.json.backupCodes.length > 0);
  const uri = new URL(result.json.totpURI);
  const secret = base32.decode(uri.searchParams.get("secret"));
  const otp = createOTP(secret);
  return { otp, codes: result.json.backupCodes, uri: result.json.totpURI };
}

async function completeEnrollment(
  account,
  enrollment,
  cookies = account.cookies,
) {
  const result = await api(
    "two-factor/verify-totp",
    { code: await enrollment.otp.totp() },
    cookies,
  );
  assert.equal(
    result.response.status,
    200,
    "A valid authenticator code was not accepted",
  );
}

async function signinChallenge(account, cookies) {
  const result = await api(
    "sign-in/email",
    { email: account.email, password: account.password },
    cookies,
  );
  assert.equal(result.response.status, 200);
  assert.equal(
    result.json.twoFactorRedirect,
    true,
    "Password sign-in must require MFA",
  );
  assert.equal(
    (await api("get-session", undefined, cookies)).json,
    null,
    "A pending MFA challenge must not be an authenticated session",
  );
}

try {
  await db.connect();
  assert.equal(
    (await createFirm({ name: "Unowned", practiceType: "solo" })).response
      .status,
    401,
  );
  const owner = await register("Firm security owner");
  const oldSession = createCookieJar();
  assert.equal(
    (
      await api(
        "sign-in/email",
        { email: owner.email, password: owner.password },
        oldSession,
      )
    ).response.status,
    200,
  );
  const foreign = await register("Other firm owner");
  const employee = await register("Employee security fixture");
  checked(
    "account signup cannot forge MFA state and anonymous firm creation is blocked",
  );

  assert.equal(
    (await requestJSON(origin, "/api/security/enrollment", {})).response.status,
    401,
  );
  const ownerSession = (await api("get-session", undefined, owner.cookies)).json
    .session;
  assert.ok(!Object.hasOwn(ownerSession, "passwordVerifiedAt"));
  const primaryProof = await db.query(
    "SELECT password_verified_at FROM session WHERE id=$1 AND user_id=$2",
    [ownerSession.id, owner.id],
  );
  assert.ok(
    primaryProof.rows[0].password_verified_at,
    "Password sign-in must record a private primary-factor proof",
  );
  await db.query(
    "UPDATE session SET password_verified_at=now()-interval '11 minutes' WHERE id=$1 AND user_id=$2",
    [ownerSession.id, owner.id],
  );
  const staleSetup = await requestJSON(
    origin,
    "/api/security/enrollment",
    {},
    owner.cookies,
  );
  assert.equal(staleSetup.response.status, 403);
  assert.equal(staleSetup.json.code, "RECENT_PASSWORD_REQUIRED");
  await db.query(
    "UPDATE session SET password_verified_at=$1 WHERE id=$2 AND user_id=$3",
    [primaryProof.rows[0].password_verified_at, ownerSession.id, owner.id],
  );
  checked(
    "QR preparation requires a recent password verification and exposes no private session fields",
  );

  const beforeSetup = await requestJSON(
    origin,
    "/app",
    undefined,
    owner.cookies,
  );
  assert.equal(beforeSetup.response.status, 307);
  assert.equal(
    new URL(beforeSetup.response.headers.get("location"), origin).pathname,
    "/onboarding/firm",
  );
  const firmBeforeMfa = await requestJSON(
    origin,
    "/onboarding/firm",
    undefined,
    owner.cookies,
  );
  assert.equal(firmBeforeMfa.response.status, 200);
  const prematureFirm = await createFirm(
    { name: "", practiceType: "solo" },
    owner.cookies,
  );
  assert.equal(prematureFirm.response.status, 400);
  assert.equal(prematureFirm.json.code, "INVALID_FIRM_NAME");
  const setupPage = await requestJSON(
    origin,
    "/onboarding/security",
    undefined,
    owner.cookies,
  );
  assert.equal(setupPage.response.status, 200);
  const securityHtml = await setupPage.response.text();
  assert.ok(securityHtml.includes("security-screen"));
  assert.ok(!securityHtml.includes('class="setup-steps"'));
  assert.ok(!securityHtml.includes("Confirm your password"));
  assert.match(securityHtml, /href="\/app"[^>]*>Skip for now<\/a>/);
  const skipped = foreign;
  const skippedFirm = await createFirm(
    { name: "Firm without 2FA", practiceType: "solo" },
    skipped.cookies,
  );
  assert.equal(skippedFirm.response.status, 200);
  await startEnrollment(skipped);
  assert.equal(
    (await firmAPI(skippedFirm.json.firm.id, skipped.cookies)).response.status,
    200,
    "Preparing an unverified authenticator must still allow skipping setup",
  );
  for (const path of ["two-factor/disable", "two-factor/get-totp-uri"]) {
    assert.equal(
      (await api(path, { password: skipped.password }, skipped.cookies))
        .response.status,
      403,
      "Skipping enrollment must not authorize factor management",
    );
  }
  checked(
    "users can skip 2FA and create and access a firm while factor management stays protected",
  );
  const enrollment = await startEnrollment(owner);
  const retryEnrollment = await startEnrollment(owner);
  assert.equal(
    retryEnrollment.uri,
    enrollment.uri,
    "A retry must preserve the pending QR",
  );
  assert.deepEqual(retryEnrollment.codes, enrollment.codes);

  assert.equal(
    (await api("two-factor/verify-totp", { code: "invalid" }, owner.cookies))
      .response.status,
    401,
  );
  await completeEnrollment(owner, enrollment);
  const afterMfa = await requestJSON(origin, "/app", undefined, owner.cookies);
  assert.equal(afterMfa.response.status, 307);
  assert.equal(
    new URL(afterMfa.response.headers.get("location"), origin).pathname,
    "/onboarding/firm",
  );
  const firmSetup = await requestJSON(
    origin,
    "/onboarding/firm",
    undefined,
    owner.cookies,
  );
  assert.equal(firmSetup.response.status, 200);
  const firmHtml = await firmSetup.response.text();
  assert.ok(
    firmHtml.includes("Sign-in complete") && firmHtml.includes("setup-screen"),
  );
  assert.ok(!firmHtml.includes('class="auth-story"'));
  checked(
    "optional MFA setup includes a skip link and firm setup remains available",
  );

  const invalid = await createFirm(
    { name: "", practiceType: "solo" },
    owner.cookies,
  );
  assert.equal(invalid.response.status, 400);
  assert.equal(
    (
      await createFirm(
        { name: "Blocked", practiceType: "solo" },
        owner.cookies,
        { Origin: "https://untrusted.example" },
      )
    ).response.status,
    403,
  );
  const created = await Promise.all(
    Array.from({ length: 3 }, () =>
      createFirm(
        {
          name: "Qudio integration firm",
          practiceType: "solo",
          userId: foreign.id,
          role: "admin",
        },
        owner.cookies,
      ),
    ),
  );
  for (const result of created)
    assert.equal(
      result.response.status,
      200,
      "Concurrent onboarding request failed",
    );
  const id = created[0].json.firm.id;
  assert.ok(
    created.every((result) => result.json.firm.id === id),
    "Repeated onboarding must return the same firm",
  );
  const membership = await db.query(
    "SELECT user_id, role FROM member WHERE organization_id=$1",
    [id],
  );
  assert.equal(membership.rows.length, 1);
  assert.equal(membership.rows[0].user_id, owner.id);
  assert.equal(membership.rows[0].role, "owner");
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS count FROM audit_event WHERE firm_id=$1",
        [id],
      )
    ).rows[0].count,
    1,
  );
  assert.equal((await firmAPI(id, owner.cookies)).response.status, 200);
  assert.equal(
    (
      await api(
        "organization/create",
        { name: "Bypass", slug: randomUUID() },
        owner.cookies,
      )
    ).response.status,
    403,
  );
  checked(
    "first-firm creation is atomic and idempotent, ignores forged ownership, and does not bypass MFA",
  );

  assert.equal(
    (await requestJSON(origin, "/api/security/enrollment", {}, owner.cookies))
      .response.status,
    403,
  );
  const dashboardPage = await requestJSON(
    origin,
    `/firm/${id}`,
    undefined,
    owner.cookies,
  );
  assert.equal(dashboardPage.response.status, 200);
  const dashboardHtml = await dashboardPage.response.text();
  assert.ok(
    dashboardHtml.includes("ws-shell") &&
      dashboardHtml.includes("Recent activity"),
  );
  for (const section of [
    "clients",
    "engagements",
    "work",
    "documents",
    "compliance",
    "billing",
    "team",
    "settings",
  ]) {
    const page = await requestJSON(
      origin,
      `/firm/${id}/${section}`,
      undefined,
      owner.cookies,
    );
    assert.equal(
      page.response.status,
      200,
      `Dashboard section ${section} must render`,
    );
  }
  assert.equal(
    (
      await requestJSON(
        origin,
        `/firm/${id}/not-a-module`,
        undefined,
        owner.cookies,
      )
    ).response.status,
    404,
  );
  assert.equal(
    (
      await requestJSON(
        origin,
        `/firm/${id}/team?q=a&q=b&role=a&role=b`,
        undefined,
        owner.cookies,
      )
    ).response.status,
    200,
  );
  const teamPage = await requestJSON(
    origin,
    `/firm/${id}/team`,
    undefined,
    owner.cookies,
  );
  const teamHtml = await teamPage.response.text();
  assert.ok(
    teamHtml.includes(owner.email) && !teamHtml.includes(foreign.email),
  );
  const changed = await updateFirm(
    id,
    {
      name: "Integration Practice Renamed",
      practiceType: "team",
      role: "admin",
      createdBy: foreign.id,
    },
    owner.cookies,
  );
  assert.equal(changed.response.status, 200);
  assert.equal(changed.json.firm.name, "Integration Practice Renamed");
  assert.equal(changed.json.firm.role, "owner");
  assert.equal(changed.json.firm.practiceType, "team");
  assert.equal(
    (
      await updateFirm(
        id,
        { name: "Integration Practice Renamed", practiceType: "team" },
        owner.cookies,
      )
    ).response.status,
    200,
  );
  const saved = await db.query(
    "SELECT f.created_by, o.name, (SELECT count(*)::int FROM audit_event WHERE firm_id=f.id AND action='firm.updated') AS updates FROM firm f JOIN organization o ON o.id=f.id WHERE f.id=$1",
    [id],
  );
  assert.equal(saved.rows[0].created_by, owner.id);
  assert.equal(
    saved.rows[0].updates,
    1,
    "Unchanged settings must not create duplicate activity",
  );
  assert.equal(
    (await updateFirm(id, { name: "", practiceType: "team" }, owner.cookies))
      .response.status,
    400,
  );
  checked(
    "dashboard and sidebar routes render live data; owner settings persist without changing ownership",
  );

  const factor = await db.query(
    "SELECT secret, backup_codes FROM two_factor WHERE user_id=$1",
    [owner.id],
  );
  assert.ok(!enrollment.uri.includes(factor.rows[0].secret));
  assert.ok(
    !factor.rows[0].backup_codes.includes(enrollment.codes[0]),
    "Recovery codes must be encrypted at rest",
  );
  checked(
    "enrollment requires a valid code and stores authenticator/recovery secrets encrypted",
  );

  assert.equal((await firmAPI(id, oldSession)).response.status, 403);
  for (const path of [
    "two-factor/get-totp-uri",
    "two-factor/generate-backup-codes",
    "two-factor/disable",
  ])
    assert.equal(
      (await api(path, { password: owner.password }, oldSession)).response
        .status,
      403,
    );
  assert.equal(
    (await requestJSON(origin, `/firm/${id}`, undefined, owner.cookies))
      .response.status,
    200,
  );
  const encodedOrganization = await api(
    "%6frganization/create",
    { name: "Bypass", slug: randomUUID() },
    owner.cookies,
  );
  assert.ok([403, 404].includes(encodedOrganization.response.status));
  const publicSession = (await api("get-session", undefined, owner.cookies))
    .json;
  assert.ok(
    !Object.hasOwn(publicSession.session, "passwordVerifiedAt") &&
      !Object.hasOwn(publicSession.session, "mfaVerifiedAt") &&
      !Object.hasOwn(publicSession.session, "mfaVersion") &&
      !Object.hasOwn(publicSession.user, "mfaVersion") &&
      !Object.hasOwn(publicSession.user, "mfaEstablishedAt"),
  );
  assert.equal(
    (
      await api(
        "two-factor/verify-totp",
        { code: await enrollment.otp.totp() },
        oldSession,
      )
    ).response.status,
    403,
  );
  await signinChallenge(owner, oldSession);
  assert.equal((await firmAPI(id, oldSession)).response.status, 401);
  await completeEnrollment(owner, enrollment, oldSession);
  assert.equal((await firmAPI(id, oldSession)).response.status, 200);
  checked(
    "older password-only sessions and sensitive MFA endpoints remain gated until that session verifies",
  );
  const verifiedSession = (await api("get-session", undefined, oldSession)).json
    .session;
  const priorProof = await db.query(
    "SELECT mfa_verified_at FROM session WHERE id=$1 AND user_id=$2",
    [verifiedSession.id, owner.id],
  );
  await db.query(
    "UPDATE session SET mfa_verified_at=now()-interval '11 minutes' WHERE id=$1 AND user_id=$2",
    [verifiedSession.id, owner.id],
  );
  const staleManagement = await api(
    "two-factor/generate-backup-codes",
    { password: owner.password },
    oldSession,
  );
  assert.equal(staleManagement.response.status, 403);
  assert.equal(staleManagement.json.code, "MFA_REAUTH_REQUIRED");
  assert.equal((await firmAPI(id, oldSession)).response.status, 200);
  await db.query(
    "UPDATE session SET mfa_verified_at=$1 WHERE id=$2 AND user_id=$3",
    [priorProof.rows[0].mfa_verified_at, verifiedSession.id, owner.id],
  );
  checked(
    "security changes require recent MFA while ordinary firm access retains its session lifetime",
  );

  const foreignEnrollment = await startEnrollment(foreign);
  await completeEnrollment(foreign, foreignEnrollment);
  const otherFirm = await createFirm(
    { name: "Another integration firm", practiceType: "team" },
    foreign.cookies,
  );
  assert.equal(otherFirm.response.status, 200);
  assert.equal(
    (await firmAPI(otherFirm.json.firm.id, owner.cookies)).response.status,
    404,
  );
  assert.equal((await firmAPI(id, foreign.cookies)).response.status, 404);
  await db.query(
    "INSERT INTO member(id, organization_id, user_id, role, created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), id, employee.id],
  );
  assert.equal((await firmAPI(id, employee.cookies)).response.status, 200);
  const existingFirmEntry = await requestJSON(
    origin,
    "/app",
    undefined,
    employee.cookies,
  );
  assert.equal(existingFirmEntry.response.status, 307);
  assert.equal(
    new URL(existingFirmEntry.response.headers.get("location"), origin)
      .pathname,
    `/firm/${id}`,
  );
  const employeeEnrollment = await startEnrollment(employee);
  await completeEnrollment(employee, employeeEnrollment);
  assert.equal((await firmAPI(id, employee.cookies)).response.status, 200);
  assert.equal(
    (
      await updateFirm(
        id,
        { name: "Forbidden employee change", practiceType: "team" },
        employee.cookies,
      )
    ).response.status,
    403,
  );
  assert.equal(
    (
      await updateFirm(
        id,
        { name: "Forbidden foreign change", practiceType: "team" },
        foreign.cookies,
      )
    ).response.status,
    404,
  );
  assert.equal(
    (
      await requestJSON(
        origin,
        `/firm/${id}/settings`,
        undefined,
        foreign.cookies,
      )
    ).response.status,
    404,
  );
  const memberTeam = await requestJSON(
    origin,
    `/firm/${id}/team`,
    undefined,
    employee.cookies,
  );
  const memberHtml = await memberTeam.response.text();
  assert.ok(
    memberHtml.includes(employee.email) && !memberHtml.includes(owner.email),
  );
  const memberSettings = await requestJSON(
    origin,
    `/firm/${id}/settings`,
    undefined,
    employee.cookies,
  );
  assert.ok(
    !(await memberSettings.response.text()).includes('id="settings-name"'),
  );
  checked(
    "team and settings pages enforce staff roles and cross-firm isolation",
  );

  const completedEntry = await requestJSON(
    origin,
    "/app",
    undefined,
    employee.cookies,
  );
  assert.equal(completedEntry.response.status, 307);
  assert.equal(
    new URL(completedEntry.response.headers.get("location"), origin).pathname,
    `/firm/${id}`,
  );

  assert.equal(
    (await firmAPI(otherFirm.json.firm.id, employee.cookies)).response.status,
    404,
  );
  const regenerated = await api(
    "two-factor/generate-backup-codes",
    { password: employee.password },
    employee.cookies,
  );
  assert.equal(regenerated.response.status, 200);
  assert.ok(regenerated.json.backupCodes.length > 0);
  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    id,
    employee.id,
  ]);
  assert.equal((await firmAPI(id, employee.cookies)).response.status, 404);
  checked(
    "employees can use optional MFA, cross-firm access is denied, and membership revocation takes effect immediately",
  );

  await api("sign-out", {}, owner.cookies);
  await signinChallenge(owner, owner.cookies);
  assert.equal(
    (
      await api(
        "two-factor/verify-backup-code",
        { code: enrollment.codes[0] },
        owner.cookies,
      )
    ).response.status,
    200,
  );
  assert.equal((await firmAPI(id, owner.cookies)).response.status, 200);
  await api("sign-out", {}, owner.cookies);
  await signinChallenge(owner, owner.cookies);
  assert.equal(
    (
      await api(
        "two-factor/verify-backup-code",
        { code: enrollment.codes[0] },
        owner.cookies,
      )
    ).response.status,
    401,
  );
  assert.equal(
    (
      await api(
        "two-factor/verify-backup-code",
        { code: enrollment.codes[1] },
        owner.cookies,
      )
    ).response.status,
    200,
  );
  checked("recovery codes can complete sign-in exactly once");

  assert.equal(
    (await api("two-factor/disable", { password: owner.password }, oldSession))
      .response.status,
    200,
  );
  assert.equal((await firmAPI(id, owner.cookies)).response.status, 401);
  const replacement = await startEnrollment(owner, oldSession);
  await completeEnrollment(owner, replacement, oldSession);
  assert.equal((await firmAPI(id, oldSession)).response.status, 200);
  assert.equal((await firmAPI(id, owner.cookies)).response.status, 401);
  checked(
    "authenticator replacement invalidates prior session proofs even after reenrollment",
  );

  assert.equal(
    (
      await api("request-password-reset", {
        email: owner.email,
        redirectTo: "/reset-password",
      })
    ).response.status,
    200,
  );
  const resetURL = await followMailAuthLink(
    origin,
    await findEmailLink({
      origin,
      email: owner.email,
      subject: "Reset your Qudio Accounts password",
      messages,
    }),
  );
  const newPassword = `Replacement passphrase ${randomUUID()}`;
  assert.equal(
    (
      await api("reset-password", {
        token: resetURL.searchParams.get("token"),
        newPassword,
      })
    ).response.status,
    200,
  );
  owner.password = newPassword;
  assert.equal((await firmAPI(id, oldSession)).response.status, 401);
  await signinChallenge(owner, oldSession);
  await completeEnrollment(owner, replacement, oldSession);
  assert.equal((await firmAPI(id, oldSession)).response.status, 200);
  checked(
    "password reset revokes sessions and still requires the existing authenticator",
  );

  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    id,
    owner.id,
  ]);
  assert.equal((await firmAPI(id, oldSession)).response.status, 404);
  assert.equal(
    (
      await createFirm(
        { name: "Restore revoked owner", practiceType: "solo" },
        oldSession,
      )
    ).response.status,
    403,
  );
  checked(
    "revoked owner access cannot be silently restored by retrying onboarding",
  );
  console.log(
    `Firm/MFA integration checks passed: ${passed}. Test accounts and firms will be removed.`,
  );
} catch (error) {
  console.error(`Firm/MFA integration check failed: ${error.message}`);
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
      "Fixture cleanup was incomplete; only uniquely named test accounts/firms were targeted.",
    );
    process.exitCode = 1;
  }
  await db.end();
}
