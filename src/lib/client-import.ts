import { ClientInputError, clientProfile } from "./client-validation";
export const importHeaders = [
  "name",
  "kind",
  "pan",
  "gstin",
  "email",
  "phone",
  "address",
];
export function parseClientCSV(text: string) {
  if (new TextEncoder().encode(text).length > 262144)
    throw new ClientInputError("CSV files must be at most 256 KB.");
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else cell += ch;
    } else if (ch === '"') {
      if (cell || closed)
        throw new ClientInputError("CSV quotes must start a field.");
      quoted = true;
    } else if (ch === "," || ch === "\n" || ch === "\r") {
      row.push(cell);
      cell = "";
      closed = false;
      if (ch !== ",") {
        if (row.some((c) => c.trim())) rows.push(row);
        row = [];
        if (ch === "\r" && text[i + 1] === "\n") i++;
      }
    } else {
      if (closed && ch.trim())
        throw new ClientInputError("Unexpected text after a quoted CSV field.");
      if (!closed) cell += ch;
    }
    if (cell.length > 3000 || rows.length > 201)
      throw new ClientInputError(
        "Import up to 200 clients with bounded field lengths.",
      );
  }
  if (quoted) throw new ClientInputError("A quoted CSV field was not closed.");
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  const header = rows
    .shift()
    ?.map((c, i) =>
      (i === 0 ? c.replace(/^\uFEFF/, "") : c).trim().toLowerCase(),
    );
  if (!header || header.join(",") !== importHeaders.join(","))
    throw new ClientInputError(
      `Use these CSV columns in order: ${importHeaders.join(", ")}.`,
    );
  if (!rows.length || rows.length > 200)
    throw new ClientInputError("Include between 1 and 200 client rows.");
  const identifiers = new Set<string>();
  return rows.map((cells, index) => {
    try {
      if (cells.length !== header.length)
        throw new ClientInputError(
          "The number of columns does not match the header.",
        );
      const profile = clientProfile(
        Object.fromEntries(header.map((name, i) => [name, cells[i]])),
      );
      for (const [type, value] of [
        ["PAN", profile.pan],
        ["GSTIN", profile.gstin],
      ])
        if (value) {
          const key = type + value;
          if (identifiers.has(key))
            throw new ClientInputError(`Duplicate ${type} within this file.`);
          identifiers.add(key);
        }
      return { row: index + 2, profile, error: null };
    } catch (e) {
      return {
        row: index + 2,
        profile: null,
        error: e instanceof ClientInputError ? e.message : "Invalid row.",
      };
    }
  });
}
export function csvCell(value: unknown) {
  const text = String(value ?? ""),
    safe = /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function exportCSV(headers: string[], rows: unknown[][]) {
  return (
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")
  );
}
