import { existsSync } from "node:fs";
import "./lib/register-server.mjs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { deliverMailBatch } = await import("../src/server/queue/worker.ts");
const firmIndex = process.argv.indexOf("--firm"),
  firmId = firmIndex < 0 ? undefined : process.argv[firmIndex + 1];
const { generateRecurring } = await import(
  "../src/server/automation/generate.ts"
);
const { queueReminders } = await import(
  "../src/server/automation/reminders.ts"
);
const { queuePortalReminders } = await import("../src/server/portal/mail.ts");
const once = process.argv.includes("--once");
let running = true;
process.on("SIGINT", () => {
  running = false;
});
process.on("SIGTERM", () => {
  running = false;
});
do {
  try {
    const recurring = await generateRecurring(firmId),
      reminders = await queueReminders(firmId),
      portalReminders = await queuePortalReminders(firmId);
    const result = {
      ...recurring,
      ...reminders,
      ...portalReminders,
      ...(await deliverMailBatch(20, firmId)),
    };
    if (once || result.sent || result.failed || result.cancelled)
      console.log(JSON.stringify({ worker: "qudio", ...result }));
  } catch {
    console.error(
      "Worker cycle failed. Check database/email configuration; job details were not printed.",
    );
    if (once) {
      process.exitCode = 1;
      break;
    }
  }
  if (!once && running)
    await new Promise((resolve) => setTimeout(resolve, 5000));
} while (!once && running);
process.exit(process.exitCode ?? 0);
