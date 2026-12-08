import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareStorageIdentity } from "./lib/storage-env.mjs";
import { ensureLocalEnv } from "./lib/local-env.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const command = process.argv[2];
if (!["setup", "up", "down", "status", "check"].includes(command)) {
  console.error("Usage: node scripts/local-dev.mjs setup|up|down|status|check");
  process.exit(1);
}
process.chdir(root);

try {
  const { values, generatedKeys } = ensureLocalEnv(
    path.join(root, ".env.local"),
  );
  prepareStorageIdentity(root, values);
  if (generatedKeys.length)
    console.log(
      "Prepared .env.local with generated development credentials. Values are not printed.",
    );
  if (command === "setup") {
    console.log(
      "Local configuration ready. Start Docker Desktop, then run npm run dev:services.",
    );
    process.exit(0);
  }
  const compose = [
    "compose",
    "--project-name",
    "qudio-local",
    "--env-file",
    ".env.local",
    "-f",
    "compose.dev.yaml",
  ];
  function docker(args) {
    const result = spawnSync("docker", args, {
      stdio: "inherit",
      windowsHide: true,
    });
    if (result.error)
      throw new Error(
        "Docker could not start. Install/start Docker Desktop and try again.",
      );
    if (result.status !== 0)
      throw new Error(
        "Docker command failed. Check Docker Desktop and the message above. Existing database data has not been removed.",
      );
  }
  if (command === "up") {
    docker([...compose, "up", "-d", "--wait", "--wait-timeout", "60"]);
    const { checkLocalStorage } = await import("./lib/local-storage.mjs");
    await checkLocalStorage(values, true);
    console.log(
      "Qudio PostgreSQL: localhost:5434. Local inbox: localhost:8025. Private S3: localhost:9000.",
    );
  } else if (command === "down") {
    docker([...compose, "down"]);
    console.log("Services stopped. The PostgreSQL volume is preserved.");
  } else if (command === "status") {
    docker([...compose, "ps"]);
  } else {
    const { default: pg } = await import("pg");
    const client = new pg.Client({
      host: "127.0.0.1",
      port: 5434,
      user: "qudio_app",
      password: values.QUDIO_DATABASE_PASSWORD,
      database: "qudio_development",
      connectionTimeoutMillis: 5000,
    });
    try {
      await client.connect();
      const { rows } = await client.query(
        "SELECT current_user, current_database(), (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_superuser",
      );
      if (rows[0]?.is_superuser !== false)
        throw new Error(
          "Expected a non-superuser application database account.",
        );
    } catch {
      throw new Error(
        "The Docker application database login could not be verified. Check that services are running and .env.local matches the database volume.",
      );
    } finally {
      await client.end();
    }
    const response = await fetch("http://127.0.0.1:8025/", {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("The local email inbox is not ready.");
    const { checkLocalStorage } = await import("./lib/local-storage.mjs");
    await checkLocalStorage(values);
    console.log(
      "Database, local email inbox and private document storage verified.",
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
