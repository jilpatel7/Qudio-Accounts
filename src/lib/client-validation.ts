export class ClientInputError extends Error {}
export type ClientProfile = {
  name: string;
  kind: "business" | "individual";
  pan: string | null;
  gstin: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
};
export type ContactProfile = {
  name: string;
  email: string;
  phone: string | null;
  designation: string | null;
  isPrimary: boolean;
};
export function objectInput(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ClientInputError("Send a valid request.");
  return value as Record<string, unknown>;
}
function text(
  value: unknown,
  label: string,
  max: number,
  required = false,
  multiline = false,
): string | null {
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
      `${label} must be at most ${max} characters and contain no control characters.`,
    );
  return result || null;
}
function email(value: unknown, required = false) {
  const result = text(value, "Email", 254, required)?.toLowerCase() ?? null;
  if (result && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result))
    throw new ClientInputError("Enter a valid email address.");
  return result;
}
function phone(value: unknown) {
  const result = text(value, "Phone", 25);
  if (
    result &&
    (!/^[+0-9 ()\-.]+$/.test(result) ||
      result.replace(/\D/g, "").length < 7 ||
      result.replace(/\D/g, "").length > 15)
  )
    throw new ClientInputError(
      "Enter a phone number containing 7 to 15 digits.",
    );
  return result;
}
export function clientProfile(value: unknown): ClientProfile {
  const input = objectInput(value);
  if (input.kind !== "business" && input.kind !== "individual")
    throw new ClientInputError("Choose business or individual.");
  const pan = text(input.pan, "PAN", 10)?.toUpperCase() ?? null;
  const gstin = text(input.gstin, "GSTIN", 15)?.toUpperCase() ?? null;
  if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan))
    throw new ClientInputError(
      "PAN must contain five letters, four digits and one letter.",
    );
  if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gstin))
    throw new ClientInputError("Enter a GSTIN in the 15-character format.");
  return {
    name: text(input.name, "Client name", 150, true)!,
    kind: input.kind,
    pan,
    gstin,
    email: email(input.email),
    phone: phone(input.phone),
    address: text(input.address, "Address", 800, false, true),
  };
}
export function contactProfile(value: unknown): ContactProfile {
  const input = objectInput(value);
  if (input.isPrimary !== undefined && typeof input.isPrimary !== "boolean")
    throw new ClientInputError("Primary contact must be true or false.");
  return {
    name: text(input.name, "Contact name", 100, true)!,
    email: email(input.email, true)!,
    phone: phone(input.phone),
    designation: text(input.designation, "Designation", 80),
    isPrimary: input.isPrimary === true,
  };
}
export function inputVersion(value: unknown): number {
  const version = objectInput(value).version;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new ClientInputError("Refresh the page before making this change.");
  return version;
}
export function requestKey(value: unknown) {
  const key = objectInput(value).requestId;
  if (
    typeof key !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)
  )
    throw new ClientInputError(
      "A valid request ID is required. Refresh and try again.",
    );
  return key;
}
