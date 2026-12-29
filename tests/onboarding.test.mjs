import test from "node:test";
import assert from "node:assert/strict";
import { parseOnboardingAction } from "../src/lib/onboarding.ts";

test("onboarding accepts explicit preference actions and bounded known sections", () => {
  assert.deepEqual(parseOnboardingAction({ action: "complete-tour" }), {
    action: "complete-tour",
  });
  assert.deepEqual(
    parseOnboardingAction({ action: "visit", section: "work" }),
    { action: "visit", section: "work" },
  );
  for (const body of [
    null,
    [],
    "skip-tour",
    {},
    { action: "delete-user" },
    { action: "visit" },
    { action: "visit", section: "work/../../users" },
    { action: "visit", section: "x".repeat(10000) },
  ]) {
    assert.throws(() => parseOnboardingAction(body));
  }
});

test("caller-supplied identity and completion fields are excluded from onboarding changes", () => {
  assert.deepEqual(
    parseOnboardingAction({
      action: "skip-tour",
      userId: "another-user",
      experience: "firm",
      checklistHidden: true,
      tourState: "completed",
      section: "work",
    }),
    { action: "skip-tour" },
  );
});
