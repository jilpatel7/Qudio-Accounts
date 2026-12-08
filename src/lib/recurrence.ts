import { ClientInputError, objectInput } from "./client-validation";
import { operationDate, operationText, opaqueId } from "./operations";
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function nextOccurrence(
  date: string,
  cadence: string,
  anchorDay: number,
) {
  const increment =
    cadence === "monthly"
      ? 1
      : cadence === "quarterly"
        ? 3
        : cadence === "annual"
          ? 12
          : 0;
  if (!increment)
    throw new ClientInputError("Choose monthly, quarterly or annual.");
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + increment);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(anchorDay, last));
  return d.toISOString().slice(0, 10);
}
export function ruleProfile(input: unknown) {
  const d = objectInput(input),
    cadence = String(d.cadence),
    nextDate = operationDate(d.nextDate, "Next occurrence", true)!,
    targetOffset = Number(d.targetOffset),
    statutoryOffset =
      d.statutoryOffset == null || d.statutoryOffset === ""
        ? null
        : Number(d.statutoryOffset);
  if (
    !["monthly", "quarterly", "annual"].includes(cadence) ||
    !Number.isInteger(targetOffset) ||
    targetOffset < 0 ||
    targetOffset > 365 ||
    (statutoryOffset !== null &&
      (!Number.isInteger(statutoryOffset) ||
        statutoryOffset < 0 ||
        statutoryOffset > 365))
  )
    throw new ClientInputError(
      "Choose a frequency and date offsets between 0 and 365 days.",
    );
  const assigneeId = opaqueId(d.assigneeId, "Assignee"),
    reviewerId = opaqueId(d.reviewerId, "Reviewer");
  if (assigneeId && assigneeId === reviewerId)
    throw new ClientInputError("Choose a different reviewer.");
  const priority = String(d.priority ?? "normal");
  if (!["low", "normal", "high", "urgent"].includes(priority))
    throw new ClientInputError("Choose a priority.");
  return {
    engagementId: opaqueId(d.engagementId, "Engagement", true)!,
    title: operationText(d.title, "Recurring work title", 150, true)!,
    cadence,
    nextDate,
    anchorDay: Number(nextDate.slice(8)),
    targetOffset,
    statutoryOffset,
    template: {
      assigneeId,
      reviewerId,
      priority,
      internalNotes: operationText(
        d.internalNotes,
        "Internal notes",
        4000,
        false,
        true,
      ),
    },
  };
}
