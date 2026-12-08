import { ClientInputError, objectInput } from "./client-validation";
export const categories = {
  tax: "Tax & compliance",
  accounting: "Accounting",
  audit: "Audit",
  advisory: "Advisory",
  other: "Other",
} as const;
export const cadences = {
  one_off: "One-off",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Annual",
} as const;
export const engagementStatuses = {
  active: "Active",
  paused: "Paused",
  closed: "Closed",
} as const;
export const workStatuses = {
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  in_review: "In review",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;
export const priorities = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
} as const;
export const reviewStatuses = {
  pending: "Pending review",
  accepted: "Accepted",
  replacement_requested: "Replacement requested",
} as const;
export type WorkStatus = keyof typeof workStatuses;
export function enumValue<T extends Record<string, string>>(
  value: unknown,
  choices: T,
  label: string,
): keyof T & string {
  if (typeof value !== "string" || !Object.hasOwn(choices, value))
    throw new ClientInputError(`Choose a valid ${label}.`);
  return value as keyof T & string;
}
export function operationText(
  value: unknown,
  label: string,
  max: number,
  required = false,
  multiline = false,
) {
  if (value == null || value === "") {
    if (required) throw new ClientInputError(`${label} is required.`);
    return null;
  }
  if (typeof value !== "string")
    throw new ClientInputError(`${label} must be text.`);
  const result = multiline
    ? value.trim().replace(/\r\n/g, "\n")
    : value.trim().replace(/\s+/g, " ");
  if (!result && required) throw new ClientInputError(`${label} is required.`);
  if (
    result.length > max ||
    (multiline
      ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
      : /[\u0000-\u001f\u007f]/
    ).test(result)
  )
    throw new ClientInputError(
      `${label} is too long or contains unsupported control characters.`,
    );
  return result || null;
}
export function operationDate(value: unknown, label: string, required = false) {
  const result = operationText(value, label, 10, required);
  if (!result) return null;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(result) ||
    Number(result.slice(0, 4)) < 1900 ||
    Number(result.slice(0, 4)) > 2200
  )
    throw new ClientInputError(
      `${label} must be a valid date between 1900 and 2200.`,
    );
  const parsed = new Date(`${result}T00:00:00Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== result
  )
    throw new ClientInputError(`${label} must be a valid calendar date.`);
  return result;
}
export function opaqueId(value: unknown, label: string, required = false) {
  return operationText(value, label, 100, required);
}
export function engagementProfile(value: unknown) {
  const input = objectInput(value),
    startsOn = operationDate(input.startsOn, "Start date", true)!,
    endsOn = operationDate(input.endsOn, "End date");
  if (endsOn && endsOn < startsOn)
    throw new ClientInputError("End date cannot precede the start date.");
  return {
    name: operationText(input.name, "Service name", 150, true)!,
    category: enumValue(input.category, categories, "service category"),
    cadence: enumValue(input.cadence, cadences, "cadence"),
    description: operationText(
      input.description,
      "Description",
      2000,
      false,
      true,
    ),
    startsOn,
    endsOn,
  };
}
export function workProfile(value: unknown, defaultAssignee: string) {
  const input = objectInput(value),
    assigneeId =
      input.assigneeId === undefined
        ? defaultAssignee
        : opaqueId(input.assigneeId, "Assignee"),
    reviewerId = opaqueId(input.reviewerId, "Reviewer");
  if (reviewerId && reviewerId === assigneeId)
    throw new ClientInputError(
      "Choose a reviewer different from the assignee, or leave review assignment empty.",
    );
  return {
    engagementId: opaqueId(input.engagementId, "Engagement", true)!,
    title: operationText(input.title, "Work title", 150, true)!,
    period: operationText(input.period, "Period", 64, true)!,
    targetDate: operationDate(input.targetDate, "Internal target date"),
    statutoryDate: operationDate(input.statutoryDate, "Statutory due date"),
    priority: enumValue(input.priority ?? "normal", priorities, "priority"),
    assigneeId,
    reviewerId,
    internalNotes: operationText(
      input.internalNotes,
      "Internal notes",
      4000,
      false,
      true,
    ),
  };
}
export function requestProfile(value: unknown) {
  const input = objectInput(value),
    minimumFiles = input.minimumFiles ?? 1;
  if (
    !Number.isInteger(minimumFiles) ||
    typeof minimumFiles !== "number" ||
    minimumFiles < 1 ||
    minimumFiles > 20
  )
    throw new ClientInputError("Minimum file count must be between 1 and 20.");
  if (input.required !== undefined && typeof input.required !== "boolean")
    throw new ClientInputError("Required must be true or false.");
  return {
    title: operationText(input.title, "Request title", 150, true)!,
    instructions: operationText(
      input.instructions,
      "Instructions",
      2000,
      false,
      true,
    ),
    dueDate: operationDate(input.dueDate, "Document due date"),
    required: input.required !== false,
    minimumFiles,
  };
}
const transitions: Record<WorkStatus, readonly WorkStatus[]> = {
  todo: ["in_progress", "cancelled"],
  in_progress: ["blocked", "in_review", "completed", "cancelled"],
  blocked: ["in_progress", "cancelled"],
  in_review: ["in_progress", "completed", "cancelled"],
  completed: ["in_progress"],
  cancelled: ["todo"],
};
export function allowedWorkTransition(from: string, to: WorkStatus) {
  return (
    Object.hasOwn(transitions, from) &&
    transitions[from as WorkStatus].includes(to)
  );
}
export function todayInZone(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function formatOperationDate(value: string | null) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
