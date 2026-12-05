import test from "node:test";
import assert from "node:assert/strict";
import {
  clientProfile,
  contactProfile,
  inputVersion,
  requestKey,
  ClientInputError,
} from "../src/lib/client-validation.ts";
test("client identifiers and emails normalize without accepting ownership or status fields", () => {
  const value = clientProfile({
    name: "  A & B   Associates ",
    kind: "business",
    pan: "abcde1234f",
    gstin: "27abcde1234f1z5",
    email: " ADMIN@EXAMPLE.TEST ",
    firmId: "forged",
    archivedAt: "2026-01-01",
  });
  assert.equal(value.name, "A & B Associates");
  assert.equal(value.pan, "ABCDE1234F");
  assert.equal(value.gstin, "27ABCDE1234F1Z5");
  assert.equal(value.email, "admin@example.test");
  assert.ok(
    !Object.hasOwn(value, "firmId") && !Object.hasOwn(value, "archivedAt"),
  );
});
test("optional profile details can be omitted and multiline addresses survive", () => {
  const profile = clientProfile({
    name: "An individual",
    kind: "individual",
    address: "Line 1\r\nLine 2",
  });
  assert.equal(profile.pan, null);
  assert.equal(profile.email, null);
  assert.equal(profile.address, "Line 1\nLine 2");
});
test("invalid identifiers, controls, oversized addresses and non-string fields are rejected", () => {
  const profile = { name: "A client", kind: "business" };
  for (const extra of [
    { pan: "wrong" },
    { gstin: "123456789012345" },
    { name: "a\u0000b" },
    { email: "a@" },
    { phone: "hello" },
    { address: "x".repeat(801) },
    { name: {} },
    { kind: "admin" },
  ])
    assert.throws(
      () => clientProfile({ ...profile, ...extra }),
      ClientInputError,
    );
});
test("contacts require name and email and cannot forge a primary flag", () => {
  assert.equal(
    contactProfile({
      name: "Contact",
      email: "ONE@EXAMPLE.TEST",
      isPrimary: true,
    }).email,
    "one@example.test",
  );
  for (const value of [
    { name: "Contact" },
    { email: "one@example.test" },
    { name: "Contact", email: "one@example.test", isPrimary: "true" },
  ])
    assert.throws(() => contactProfile(value), ClientInputError);
});
test("writes require positive safe integer versions and bounded request identifiers", () => {
  for (const version of [null, 0, -1, 1.5, "1", Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => inputVersion({ version }), ClientInputError);
  assert.equal(inputVersion({ version: 1 }), 1);
  assert.equal(
    requestKey({ requestId: "00000000-0000-4000-8000-000000000001" }),
    "00000000-0000-4000-8000-000000000001",
  );
  assert.throws(() => requestKey({ requestId: "unsafe" }), ClientInputError);
});
