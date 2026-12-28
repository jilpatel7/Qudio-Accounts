import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
// Use only disposable local containers. No cloud or development credentials.
const env = { ...process.env };
for (const line of readFileSync("deploy/aws/.env.example", "utf8").split(/\r?\n/)) {
  const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (match) env[match[1]] = match[2] || "image-smoke-only";
}
env.APP_HOSTNAME = "qudio.example.test";
env.SMTP_HOST = "smtp.example.test";
env.S3_ENDPOINT = "https://storage.example.test";
env.POSTGRES_PASSWORD = randomBytes(24).toString("hex");
env.QUDIO_DATABASE_PASSWORD = randomBytes(24).toString("hex");
env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
const project = `qudio-image-check-${Date.now()}`;
const compose = ["compose", "--project-name", project, "-f", "deploy/aws/compose.yaml"];
function docker(args, allowFailure = false) {
  const result = spawnSync("docker", args, {
    env,
    encoding: "utf8",
    windowsHide: true,
    timeout: 180000,
    maxBuffer: 2 * 1024 * 1024,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (!allowFailure && result.status !== 0)
    throw new Error("Local deployment smoke command failed.");
  return result;
}
let started = false;
try {
  docker([...compose, "config", "--quiet"]);
  started = true;
  docker([...compose, "up", "-d", "--no-build", "web", "worker"]);
  docker([...compose, "exec", "-T", "web", "node", "--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import pg from 'pg';
    for (let i = 0; i < 60; i++) {
      try {
        const response = await fetch('http://127.0.0.1:3000/');
        if (response.ok) break;
      } catch {}
      if (i === 59) throw new Error('Web process did not become ready');
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    for (const route of ['/', '/login', '/register', '/portal/login']) {
      const response = await fetch('http://127.0.0.1:3000' + route);
      assert.equal(response.status, 200, route);
      console.log('PASS page ' + route);
    }
    const guarded = await fetch('http://127.0.0.1:3000/app', { redirect: 'manual' });
    assert.ok([303, 307, 308].includes(guarded.status));
    console.log('PASS unauthenticated workspace redirect');
    for (const file of ['.env', '.env.local', 'deploy/aws/.env'])
      assert.equal(fs.existsSync(file), false, file + ' must not be in the image');
    console.log('PASS no environment files in image');
    assert.equal(process.getuid(), 1000);
    console.log('PASS app runs as non-root');
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    try {
      await db.connect();
      const result = await db.query('SELECT rolsuper FROM pg_roles WHERE rolname = current_user');
      assert.equal(result.rows[0].rolsuper, false);
      const migration = await db.query('SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations');
      assert.ok(migration.rows[0].count >= 10);
      console.log('PASS migrations applied as non-superuser');
    } finally { await db.end(); }
  `]);
  docker([...compose, "exec", "-T", "worker", "npm", "run", "worker:once"]);
  console.log("PASS local AWS image/database/worker smoke check");
} catch (error) {
  process.exitCode = 1;
  if (started) docker([...compose, "logs", "--tail", "40", "migrate", "web", "worker"], true);
  console.error(error.message);
} finally {
  // The unique project above owns only containers and volumes created by this run.
  if (started) {
    const cleanup = docker([...compose, "down", "--volumes"], true);
    if (cleanup.status !== 0) process.exitCode = 1;
  }
}
