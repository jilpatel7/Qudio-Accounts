import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

test("AWS setup generates independent secrets without printing them and refuses to rotate existing credentials", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "qudio-deploy-"));
  try {
    for (const filename of ["configure.mjs", ".env.example"])
      copyFileSync(new URL(`../deploy/aws/${filename}`, import.meta.url), path.join(directory, filename));
    const run = () => spawnSync(process.execPath, [path.join(directory, "configure.mjs"), "qudio.203-0-113-10.sslip.io"], { encoding: "utf8" });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const contents = readFileSync(path.join(directory, ".env"), "utf8");
    const secrets = ["POSTGRES_PASSWORD", "QUDIO_DATABASE_PASSWORD", "BETTER_AUTH_SECRET"].map((key) => {
      const value = contents.match(new RegExp(`^${key}=(.+)$`, "m"))?.[1];
      assert.match(value, /^[a-f0-9]{64}$/);
      assert.equal((result.stdout + result.stderr).includes(value), false);
      return value;
    });
    assert.equal(new Set(secrets).size, 3);
    assert.match(contents, /^APP_HOSTNAME=qudio\.203-0-113-10\.sslip\.io$/m);
    assert.notEqual(run().status, 0);
    assert.equal(readFileSync(path.join(directory, ".env"), "utf8"), contents);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("AWS setup rejects URL/path and configuration-injection input before writing an environment file", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "qudio-deploy-"));
  try {
    copyFileSync(new URL("../deploy/aws/configure.mjs", import.meta.url), path.join(directory, "configure.mjs"));
    for (const hostname of ["https://example.com", "example.com/path", "example.com\nPOSTGRES_PASSWORD=forged", "-bad.example.com"]) {
      const result = spawnSync(process.execPath, [path.join(directory, "configure.mjs"), hostname], { encoding: "utf8" });
      assert.notEqual(result.status, 0);
      assert.equal(existsSync(path.join(directory, ".env")), false);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("AWS test migrations reject development, external and administrator database targets before connecting", () => {
  for (const connection of [
    "postgresql://qudio_app:do-not-print@localhost/qudio_development",
    "postgresql://qudio_app:do-not-print@example.com/qudio_testing",
    "postgresql://postgres:do-not-print@postgres/qudio_testing",
  ]) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("../deploy/aws/migrate.mjs", import.meta.url))], {
      env: { ...process.env, DATABASE_URL: connection },
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /AWS test migrations require/);
    assert.equal((result.stdout + result.stderr).includes("do-not-print"), false);
  }
});
