import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (e) {
      if (
        e.code === "ERR_MODULE_NOT_FOUND" &&
        context.parentURL?.endsWith(".ts") &&
        specifier.startsWith(".")
      )
        return next(specifier + ".ts", context);
      throw e;
    }
  },
});
const { invoiceProfile, decimalUnits, invoiceNumber } = await import(
  "../src/lib/billing.ts"
);
const { parseClientCSV, csvCell } = await import("../src/lib/client-import.ts");
const { nextOccurrence } = await import("../src/lib/recurrence.ts");
const draft = {
  issuedOn: "2026-12-01",
  dueDate: "2026-12-10",
  placeOfSupply: "Maharashtra 27",
  taxMode: "intra",
  lines: [
    {
      description: "Professional fees",
      quantity: "2",
      rate: "1000.00",
      discountRate: "10",
      taxRate: "18",
    },
  ],
};
test("invoice arithmetic calculates exact paise and separately rounded tax components", () => {
  const r = invoiceProfile(draft);
  assert.equal(r.subtotal, 200000);
  assert.equal(r.discount, 20000);
  assert.equal(r.cgst, 16200);
  assert.equal(r.sgst, 16200);
  assert.equal(r.total, 212400);
  assert.equal(invoiceProfile({ ...draft, taxMode: "inter" }).igst, 32400);
  assert.equal(decimalUnits("0.29", "Money"), 29);
  assert.equal(
    invoiceProfile({
      ...draft,
      taxMode: "none",
      lines: [
        {
          description: "Fraction",
          quantity: "0.125",
          rate: "0.12",
          taxRate: "0",
        },
      ],
    }).total,
    2,
  );
});
test("invoices reject invalid decimals, negative fees, forged totals and excessive precision", () => {
  for (const value of ["-1", "1e3", "NaN", "10.123", "Infinity"])
    assert.throws(() => decimalUnits(value, "Money"));
  assert.throws(() => invoiceProfile({ ...draft, dueDate: "2026-11-30" }));
  assert.throws(() => invoiceProfile({ ...draft, taxMode: "none" }));
  assert.throws(() =>
    invoiceProfile({
      ...draft,
      lines: [{ ...draft.lines[0], discountRate: "100.01" }],
    }),
  );
  assert.equal(invoiceProfile({ ...draft, total: 1 }).total, 212400);
});
test("invoice numbers fit their financial-year series and cannot exceed the sequence bound", () => {
  assert.equal(invoiceNumber("INV", "2026-03-31", 1), "INV/2526/000001");
  assert.equal(invoiceNumber("INV", "2026-04-01", 2), "INV/2627/000002");
  assert.throws(() => invoiceNumber("TOOLONG", "2026-12-01", 1));
  assert.throws(() => invoiceNumber("INV", "2026-12-01", 1000000));
});
test("recurring dates preserve the original anchor across month ends and leap years", () => {
  assert.equal(nextOccurrence("2027-01-31", "monthly", 31), "2027-02-28");
  assert.equal(nextOccurrence("2027-02-28", "monthly", 31), "2027-03-31");
  assert.equal(nextOccurrence("2028-02-29", "annual", 29), "2029-02-28");
  assert.equal(nextOccurrence("2026-11-30", "quarterly", 30), "2027-02-28");
});
test("CSV preview handles quoted commas/newlines and rejects malformed or duplicate identifiers", () => {
  const header = "name,kind,pan,gstin,email,phone,address\r\n",
    rows = parseClientCSV(
      header + '"A, B",business,ABCDE1234F,,a@example.test,,"Line 1\nLine 2"',
    );
  assert.equal(rows[0].profile.name, "A, B");
  assert.equal(rows[0].profile.address, "Line 1\nLine 2");
  assert.throws(() => parseClientCSV(header + '"Unclosed,business,,,,,'));
  assert.throws(() => parseClientCSV("name,kind\nA,business"));
  assert.ok(
    parseClientCSV(
      header + "A,business,ABCDE1234F,,,,\nB,business,ABCDE1234F,,,,",
    )[1].error,
  );
  assert.match(csvCell("=SUM(A1:A2)"), /^"'/);
});
