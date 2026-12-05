import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  createCookieJar,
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
    "Authentication integration checks only run against local Qudio development services.",
  );

const email = `qudio-auth-${randomUUID()}@example.test`;
const unknownEmail = `qudio-unknown-${randomUUID()}@example.test`;
const password = `A long Qudio test passphrase ${randomUUID()}`;
const newPassword = `A new Qudio test passphrase ${randomUUID()}`;
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const messages = new Set();
let userId;
let passed = 0;

function checked(label) {
  passed++;
  console.log(`PASS ${label}`);
}

const jar = createCookieJar;
const api = (route, body, cookies, headers) =>
  requestAuth(origin, route, body, cookies, headers);
const emailLink = (subject) =>
  findEmailLink({ origin, email, subject, messages });
const followAuthLink = (url) => followMailAuthLink(origin, url);

try {
  await client.connect();
  for (const route of [
    "/register",
    "/login",
    "/forgot-password",
    "/verify-email",
    "/reset-password?token=invalid-integration-fixture",
  ]) {
    const response = await fetch(`${origin}${route}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(
      html,
      /<form\b[^>]*method="post"/i,
      "Authentication forms must not fall back to GET requests that expose credentials in URLs",
    );
  }
  checked("account forms use POST even before JavaScript hydration");
  const anonymous = await fetch(`${origin}/app`, { redirect: "manual" });
  assert.equal(anonymous.status, 307);
  assert.equal(
    new URL(anonymous.headers.get("location"), origin).pathname,
    "/login",
  );
  checked("anonymous users cannot open the account page");

  const short = await api("sign-up/email", {
    name: "Qudio integration",
    email,
    password: "short",
  });
  assert.equal(short.response.status, 400);
  const longName = await api("sign-up/email", {
    name: "x".repeat(101),
    email,
    password,
  });
  assert.equal(
    longName.response.status,
    400,
    "The server must enforce the name limit independently of the form",
  );
  const signup = await api("sign-up/email", {
    name: "Qudio integration",
    email,
    password,
    callbackURL: "/login?verified=1",
  });
  assert.equal(signup.response.status, 200, "Account registration failed");
  const { rows } = await client.query(
    'SELECT u.id, u.email_verified, a.password FROM "user" u JOIN account a ON a.user_id=u.id WHERE u.email=$1',
    [email],
  );
  assert.equal(rows.length, 1);
  userId = rows[0].id;
  assert.equal(rows[0].email_verified, false);
  assert.ok(
    rows[0].password && rows[0].password !== password,
    "Password must be hashed",
  );
  checked(
    "registration validates password length and persists an unverified account with a hashed password",
  );

  const duplicate = await api("sign-up/email", {
    name: "Qudio integration",
    email,
    password,
    callbackURL: "/login?verified=1",
  });
  assert.equal(
    duplicate.response.status,
    signup.response.status,
    "Duplicate signup leaked account existence through its status",
  );
  const unverified = await api("sign-in/email", { email, password });
  assert.equal(unverified.response.status, 403);
  checked(
    "duplicate registration stays generic and unverified sign-in is blocked",
  );

  const verificationURL = await emailLink("Verify your Qudio Accounts email");
  const destination = await followAuthLink(verificationURL);
  assert.equal(destination.pathname.replace(/\/$/, ""), "/login");
  const verified = await client.query(
    'SELECT email_verified FROM "user" WHERE id=$1',
    [userId],
  );
  assert.equal(verified.rows[0].email_verified, true);
  checked(
    "verification email is delivered locally and its link verifies the persisted account",
  );

  const badOrigin = await api("sign-in/email", { email, password }, undefined, {
    Origin: "https://untrusted.example",
  });
  assert.equal(badOrigin.response.status, 403);
  const wrong = await api("sign-in/email", {
    email,
    password: "A wrong but long enough password",
  });
  assert.equal(wrong.response.status, 401);
  checked("untrusted origins and incorrect passwords are rejected");
  const unsafeCallback = await api("send-verification-email", {
    email,
    callbackURL: "https://untrusted.example/collect",
  });
  assert.equal(unsafeCallback.response.status, 403);
  checked("authentication callbacks reject untrusted redirect destinations");

  const first = jar();
  const signedIn = await api("sign-in/email", { email, password }, first);
  assert.equal(signedIn.response.status, 200);
  const sessionCookie = signedIn.response.headers
    .getSetCookie()
    .find((value) => value.includes("session_token="));
  assert.ok(
    sessionCookie &&
      /httponly/i.test(sessionCookie) &&
      /samesite=lax/i.test(sessionCookie),
    "Session cookie must be HTTP-only and same-site",
  );
  assert.equal(
    (await api("get-session", undefined, first)).json.user.email,
    email,
  );
  const protectedPage = await fetch(`${origin}/app`, {
    headers: { Cookie: first.header() },
    redirect: "manual",
  });
  assert.equal(protectedPage.status, 307);
  assert.equal(
    new URL(protectedPage.headers.get("location"), origin).pathname,
    "/onboarding/security",
  );
  checked(
    "verified sign-in creates a protected HTTP-only session and opens the account page",
  );

  assert.equal((await api("sign-out", {}, first)).response.status, 200);
  assert.equal((await api("get-session", undefined, first)).json, null);
  checked("sign-out invalidates the session");

  const second = jar();
  const third = jar();
  assert.equal(
    (await api("sign-in/email", { email, password }, second)).response.status,
    200,
  );
  assert.equal(
    (await api("sign-in/email", { email, password }, third)).response.status,
    200,
  );
  const recovery = await api("request-password-reset", {
    email,
    redirectTo: "/reset-password",
  });
  const unknown = await api("request-password-reset", {
    email: unknownEmail,
    redirectTo: "/reset-password",
  });
  assert.equal(recovery.response.status, 200);
  assert.equal(unknown.response.status, recovery.response.status);
  assert.deepEqual(unknown.json, recovery.json);
  const resetURL = await emailLink("Reset your Qudio Accounts password");
  const resetDestination = await followAuthLink(resetURL);
  const token = resetDestination.searchParams.get("token");
  assert.ok(token, "Password reset link did not include its token");
  assert.equal(
    (await api("reset-password", { newPassword, token })).response.status,
    200,
  );
  assert.equal((await api("get-session", undefined, second)).json, null);
  assert.equal((await api("get-session", undefined, third)).json, null);
  assert.equal(
    (await api("sign-in/email", { email, password })).response.status,
    401,
  );
  const replay = await api("reset-password", { newPassword: password, token });
  assert.ok(
    replay.response.status >= 400,
    "Password reset token must not be reusable",
  );
  assert.equal(
    (await api("sign-in/email", { email, password: newPassword })).response
      .status,
    200,
  );
  checked(
    "recovery stays generic, changes the password, revokes existing sessions, and rejects token reuse",
  );

  const rateLimits = await client.query(
    "SELECT count(*)::int AS count FROM rate_limit",
  );
  assert.ok(rateLimits.rows[0].count > 0);
  checked("authentication rate-limit records are persisted in PostgreSQL");
  console.log(
    `Authentication integration checks passed: ${passed}. Test records will be removed.`,
  );
} catch (error) {
  // Assertion messages intentionally contain no passwords, cookies, email URLs or tokens.
  console.error(`Authentication integration check failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  try {
    if (!userId) {
      const found = await client.query('SELECT id FROM "user" WHERE email=$1', [
        email,
      ]);
      userId = found.rows[0]?.id;
    }
    if (userId) {
      await client.query("DELETE FROM verification WHERE value=$1", [userId]);
      await client.query('DELETE FROM "user" WHERE id=$1 AND email=$2', [
        userId,
        email,
      ]);
    }
    if (messages.size)
      await fetch("http://127.0.0.1:8025/api/v1/messages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ IDs: [...messages] }),
      });
  } catch {
    console.error(
      "Test cleanup was incomplete. Only uniquely named integration-test records were targeted.",
    );
    process.exitCode = 1;
  }
  await client.end();
}
