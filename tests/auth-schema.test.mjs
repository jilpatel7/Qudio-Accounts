import test from "node:test";
import assert from "node:assert/strict";
import { getAuthTables } from "@better-auth/core/db";
import { getTableColumns } from "drizzle-orm";
import * as schema from "../src/server/db/schema.ts";
import { authPolicy } from "../src/server/auth/policy.ts";

test("generated Drizzle schema matches the installed authentication library metadata", () => {
  const expected = getAuthTables(authPolicy);
  assert.deepEqual(Object.keys(schema).sort(), Object.keys(expected).sort());
  for (const [name, definition] of Object.entries(expected)) {
    const columns = getTableColumns(schema[name]);
    assert.ok(columns.id?.primary, `${name} must have its primary key`);
    for (const [field, attributes] of Object.entries(definition.fields)) {
      assert.ok(
        columns[field],
        `${name}.${field} is required by the installed authentication library`,
      );
      if (attributes.required)
        assert.ok(
          columns[field].notNull,
          `${name}.${field} must not be nullable`,
        );
    }
    assert.deepEqual(
      Object.keys(columns).sort(),
      ["id", ...Object.keys(definition.fields)].sort(),
    );
  }
});
