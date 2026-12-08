import { ClientInputError } from "./client-validation";
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const types: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export function validateDocumentFile(name: string, bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_FILE_BYTES)
    throw new ClientInputError("Choose a file between 1 byte and 20 MB.");
  if (
    !name ||
    name.length > 200 ||
    /[\\/\x00-\x1f\x7f]/.test(name) ||
    name === "." ||
    name === ".."
  )
    throw new ClientInputError(
      "Choose a file with a simple name of at most 200 characters.",
    );
  const extension = name.split(".").pop()?.toLowerCase() ?? "",
    contentType = types[extension];
  if (!contentType)
    throw new ClientInputError(
      "Use PDF, PNG, JPEG, WebP, TXT, CSV, DOCX or XLSX.",
    );
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 16));
  const signatures: Record<string, boolean> = {
    pdf: head.startsWith("%PDF-"),
    png:
      bytes[0] === 137 &&
      head.slice(1, 4) === "PNG" &&
      bytes[4] === 13 &&
      bytes[5] === 10 &&
      bytes[6] === 26 &&
      bytes[7] === 10,
    jpg: bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    jpeg: bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    webp: head.startsWith("RIFF") && head.slice(8, 12) === "WEBP",
    docx: head.startsWith("PK\x03\x04"),
    xlsx: head.startsWith("PK\x03\x04"),
  };
  if (extension === "txt" || extension === "csv") {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) throw new Error();
    } catch {
      throw new ClientInputError("Text and CSV files must contain UTF-8 text.");
    }
  } else if (!signatures[extension])
    throw new ClientInputError("The file contents do not match its extension.");
  return { originalName: name, contentType, size: bytes.length };
}
