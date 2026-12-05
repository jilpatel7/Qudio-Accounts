import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import { ensureLocalEnv } from "../scripts/lib/local-env.mjs";

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "qudio-env-test-"));
  t.after(() => {
    const resolved = realpathSync(dir);
    assert.equal(path.dirname(resolved), realpathSync(tmpdir()));
    assert.ok(path.basename(resolved).startsWith("qudio-env-test-"));
    rmSync(resolved, { recursive: true, force: true });
  });
  return path.join(dir, ".env.local");
}

test("creates independent secrets and a correctly scoped database connection", (t) => {
  const file = fixture(t);
  const { values } = ensureLocalEnv(file);
  assert.notEqual(values.POSTGRES_PASSWORD, values.QUDIO_DATABASE_PASSWORD);
  assert.notEqual(values.BETTER_AUTH_SECRET, values.QUDIO_DATABASE_PASSWORD);
  assert.ok(values.BETTER_AUTH_SECRET.length >= 32);
  const url = new URL(values.DATABASE_URL);
  assert.equal(url.username, "qudio_app");
  assert.equal(url.password, values.QUDIO_DATABASE_PASSWORD);
  assert.equal(url.port, "5434");
  assert.equal(url.pathname, "/qudio_development");
});

test("rerunning setup does not rotate secrets or overwrite an existing file", (t) => {
  const file = fixture(t);
  const first = ensureLocalEnv(file);
  const before = readFileSync(file, "utf8");
  const second = ensureLocalEnv(file);
  assert.deepEqual(second.values, first.values);
  assert.deepEqual(second.generatedKeys, []);
  assert.equal(readFileSync(file, "utf8"), before);
});

test("preserves an existing database URL, auth secret, and custom settings", (t) => {
  const file = fixture(t);
  writeFileSync(
    file,
    'DATABASE_URL="postgresql://existing:secret@localhost:5555/other"\nBETTER_AUTH_SECRET="an-existing-development-auth-secret"\nCUSTOM_SETTING="keep this"',
  );
  ensureLocalEnv(file);
  const parsed = parseEnv(readFileSync(file, "utf8"));
  assert.equal(
    parsed.DATABASE_URL,
    "postgresql://existing:secret@localhost:5555/other",
  );
  assert.equal(
    parsed.BETTER_AUTH_SECRET,
    "an-existing-development-auth-secret",
  );
  assert.equal(parsed.CUSTOM_SETTING, "keep this");
});

test("fills blank template values and produces a parseable environment file", (t) => {
  const file = fixture(t);
  writeFileSync(
    file,
    "QUDIO_DATABASE_PASSWORD=\nDATABASE_URL=\nBETTER_AUTH_SECRET=\nSMTP_FROM=\n",
  );
  const { values } = ensureLocalEnv(file);
  const parsed = parseEnv(readFileSync(file, "utf8"));
  assert.equal(parsed.DATABASE_URL, values.DATABASE_URL);
  assert.equal(parsed.QUDIO_DATABASE_PASSWORD, values.QUDIO_DATABASE_PASSWORD);
  assert.equal(parsed.SMTP_FROM, "Qudio Accounts <hello@qudio.local>");
});

test("rejects unsafe SQL-literal passwords without writing the file", (t) => {
  const file = fixture(t);
  const before = "QUDIO_DATABASE_PASSWORD=contains-a-quote'\n";
  writeFileSync(file, before);
  assert.throws(() => ensureLocalEnv(file), /at least 24 letters or digits/);
  assert.equal(readFileSync(file, "utf8"), before);
});
