import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (
        error.code === "ERR_MODULE_NOT_FOUND" &&
        context.parentURL?.endsWith(".ts") &&
        specifier.startsWith(".")
      )
        return next(specifier + ".ts", context);
      throw error;
    }
  },
});
const {
  operationDate,
  engagementProfile,
  workProfile,
  requestProfile,
  allowedWorkTransition,
  todayInZone,
  enumValue,
} = await import("../src/lib/operations.ts");
const { validateDocumentFile, MAX_FILE_BYTES } = await import(
  "../src/lib/document-files.ts"
);
test("calendar dates reject rollover and preserve the firm's local day", () => {
  assert.equal(operationDate("2028-02-29", "Date"), "2028-02-29");
  for (const value of ["2026-02-29", "2026-04-31", "2026-2-01", "1800-01-01"])
    assert.throws(() => operationDate(value, "Date"));
  assert.equal(
    todayInZone("Asia/Kolkata", new Date("2026-11-30T20:00:00Z")),
    "2026-12-01",
  );
});
test("work and request validation rejects forged transitions, self-review and missing requirements", () => {
  assert.equal(allowedWorkTransition("todo", "completed"), false);
  assert.equal(allowedWorkTransition("in_progress", "in_review"), true);
  assert.equal(allowedWorkTransition("completed", "in_progress"), true);
  assert.throws(() =>
    workProfile(
      {
        engagementId: "e",
        title: "Prepare",
        period: "November",
        assigneeId: "u",
        reviewerId: "u",
      },
      "u",
    ),
  );
  assert.throws(() => requestProfile({ title: "Statements", minimumFiles: 0 }));
  assert.throws(() =>
    requestProfile({ title: "Statements", minimumFiles: 21 }),
  );
  assert.throws(() => enumValue("toString", { active: "Active" }, "status"));
  assert.throws(() =>
    engagementProfile({
      name: "Tax",
      category: "tax",
      cadence: "monthly",
      startsOn: "2026-12-01",
      endsOn: "2026-11-30",
    }),
  );
});
test("file validation rejects spoofed contents, unsafe names and unsupported formats", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7\nfile");
  assert.equal(
    validateDocumentFile("return.pdf", pdf).contentType,
    "application/pdf",
  );
  for (const name of [
    "../return.pdf",
    "a\\return.pdf",
    "return\r\n.pdf",
    "return.exe",
  ])
    assert.throws(() => validateDocumentFile(name, pdf));
  assert.throws(() =>
    validateDocumentFile(
      "return.pdf",
      new TextEncoder().encode("<script>alert(1)</script>"),
    ),
  );
  assert.throws(() => validateDocumentFile("empty.txt", new Uint8Array()));
  assert.throws(() =>
    validateDocumentFile("big.txt", new Uint8Array(MAX_FILE_BYTES + 1)),
  );
  assert.throws(() =>
    validateDocumentFile("binary.csv", new Uint8Array([255, 0, 1])),
  );
  assert.equal(
    validateDocumentFile(
      "data.csv",
      new TextEncoder().encode("name,value\nA,100"),
    ).contentType,
    "text/csv",
  );
});
