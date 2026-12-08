import { ensureLocalEnv } from "./lib/local-env.mjs";
import { checkLocalStorage } from "./lib/local-storage.mjs";
const { values } = ensureLocalEnv(".env.local");
try {
  await checkLocalStorage(values, process.argv[2] === "setup");
  console.log(
    "Private storage verified: upload/download, anonymous denial and bucket isolation.",
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
