import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  createCookieJar,
  requestAuth,
  requestJSON,
} from "./lib/auth-test-helpers.mjs";

process.loadEnvFile(".env.local");
const origin = new URL(process.env.BETTER_AUTH_URL).origin;
const dbURL = new URL(process.env.DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(new URL(origin).hostname) ||
  !["localhost", "127.0.0.1"].includes(dbURL.hostname) ||
  dbURL.pathname !== "/qudio_development"
)
  throw new Error(
    "Onboarding checks only run against local development services.",
  );
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
const users = [];
let firmId;
let passed = 0;
const checked = (label) => {
  passed++;
  console.log(`PASS ${label}`);
};
async function person() {
  const email = `onboarding-${randomUUID()}@example.test`,
    password = `Onboarding check passphrase ${randomUUID()}`;
  const signup = await requestAuth(origin, "sign-up/email", {
    name: "Onboarding check",
    email,
    password,
    callbackURL: "/login",
  });
  assert.equal(signup.response.status, 200);
  const result = await db.query(
    'UPDATE "user" SET email_verified=true WHERE email=$1 RETURNING id',
    [email],
  );
  const record = { id: result.rows[0].id, email, cookies: createCookieJar() };
  users.push(record);
  assert.equal(
    (
      await requestAuth(
        origin,
        "sign-in/email",
        { email, password },
        record.cookies,
      )
    ).response.status,
    200,
  );
  return record;
}
try {
  await db.connect();
  const owner = await person(),
    employee = await person(),
    portal = await person();
  const created = await requestJSON(
    origin,
    "/api/firm/onboarding",
    { name: "Onboarding check firm", practiceType: "team" },
    owner.cookies,
  );
  assert.equal(created.response.status, 200);
  firmId = created.json.firm.id;
  await db.query(
    "INSERT INTO member(id, organization_id, user_id, role, created_at) VALUES($1,$2,$3,'member',now())",
    [randomUUID(), firmId, employee.id],
  );
  const path = `/api/onboarding?firmId=${firmId}`;
  const get = (account = owner, suffix = "") =>
    requestJSON(origin, path + suffix, undefined, account?.cookies);
  const post = (body, account = owner, suffix = "", headers = {}) =>
    requestJSON(origin, path + suffix, body, account.cookies, headers);
  assert.equal((await requestJSON(origin, path)).response.status, 401);
  assert.equal((await get(portal)).response.status, 404);
  const initial = (await get()).json;
  assert.equal(initial.experience, "firm");
  assert.equal(initial.tourState, "unseen");
  assert.equal(
    initial.tasks.find((task) => task.id === "clients").complete,
    false,
  );
  assert.equal((await get(employee)).json.experience, "employee");
  checked(
    "onboarding requires current access and derives manager/employee experience on the server",
  );

  assert.equal(
    (
      await post({ action: "skip-tour" }, owner, "", {
        Origin: "https://untrusted.example",
      })
    ).response.status,
    403,
  );
  for (const body of [
    { action: "invented" },
    { action: "visit", section: "../users" },
  ])
    assert.equal((await post(body)).response.status, 400);
  const tooLarge = await post({
    action: "skip-tour",
    padding: "x".repeat(2048),
  });
  assert.equal(tooLarge.response.status, 413);
  assert.equal(
    (
      await post({
        action: "skip-tour",
        userId: employee.id,
        experience: "employee",
      })
    ).response.status,
    200,
  );
  assert.equal((await get()).json.tourState, "skipped");
  assert.equal((await get(employee)).json.tourState, "unseen");
  await post({ action: "complete-tour" });
  await post({ action: "skip-tour" });
  assert.equal(
    (await get()).json.tourState,
    "completed",
    "Closing replay must preserve completion",
  );
  await post({ action: "dismiss-checklist" });
  assert.equal((await get()).json.checklistHidden, true);
  await post({ action: "show-checklist" });
  assert.equal((await get()).json.checklistHidden, false);
  checked(
    "origin/body validation, per-user isolation, durable skip/completion and checklist visibility",
  );

  const client = await requestJSON(
    origin,
    `/api/firm/${firmId}/clients`,
    {
      name: "Onboarding check client",
      kind: "business",
      requestId: randomUUID(),
    },
    owner.cookies,
  );
  assert.equal(client.response.status, 200);
  const clientId = client.json.client.id;
  assert.equal(
    (await get()).json.tasks.find((task) => task.id === "clients").complete,
    true,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await post({ action: "visit", section: "work" }, employee)).response
        .status,
      200,
    );
  assert.equal(
    (await get(employee)).json.tasks.find((task) => task.id === "work")
      .complete,
    true,
  );
  const visited = await db.query(
    "SELECT visited FROM user_onboarding WHERE user_id=$1 AND experience='employee'",
    [employee.id],
  );
  assert.deepEqual(visited.rows[0].visited, ["work"]);
  checked(
    "manager checklist reflects real records and repeated employee visits stay idempotent",
  );

  await db.query(
    "INSERT INTO client_contact(id,firm_id,client_id,name,email) VALUES($1,$2,$3,'Onboarding contact',$4)",
    [randomUUID(), firmId, clientId, portal.email],
  );
  await db.query(
    "INSERT INTO client_access_grant(id,firm_id,client_id,user_id,email) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), firmId, clientId, portal.id, portal.email],
  );
  const suffix = `&clientId=${clientId}`;
  const state = (await get(portal, suffix)).json;
  assert.equal(state.experience, "portal");
  assert.equal(state.tourState, "unseen");
  assert.ok(
    state.tasks.every((task) =>
      task.href.startsWith(`/portal/${firmId}/${clientId}/`),
    ),
  );
  await post({ action: "skip-tour" }, portal, suffix);
  assert.equal((await get(portal, suffix)).json.tourState, "skipped");
  await db.query(
    "UPDATE client_access_grant SET revoked_at=now() WHERE user_id=$1 AND client_id=$2",
    [portal.id, clientId],
  );
  assert.equal((await get(portal, suffix)).response.status, 404);
  await db.query("DELETE FROM member WHERE organization_id=$1 AND user_id=$2", [
    firmId,
    employee.id,
  ]);
  assert.equal((await get(employee)).response.status, 404);
  checked(
    "portal guidance is separate and membership/grant revocation blocks onboarding access immediately",
  );
  console.log(`Onboarding integration checks passed: ${passed}.`);
} catch (error) {
  console.error(`Onboarding check failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (firmId) await db.query("DELETE FROM organization WHERE id=$1", [firmId]);
  for (const user of users)
    await db.query('DELETE FROM "user" WHERE id=$1 AND email=$2', [
      user.id,
      user.email,
    ]);
  await db.end();
}
