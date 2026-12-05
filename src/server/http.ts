import "server-only";
import { AccessError } from "./access";
import { getServerConfig } from "./config";

export async function readMutationBody(request: Request): Promise<unknown> {
  if (request.headers.get("origin") !== getServerConfig().authOrigin)
    throw new AccessError(
      403,
      "INVALID_ORIGIN",
      "This request is not allowed.",
    );
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new AccessError(415, "JSON_REQUIRED", "Send a JSON request.");
  const reader = request.body?.getReader();
  if (!reader)
    throw new AccessError(400, "INVALID_BODY", "The request is empty.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        throw new AccessError(
          413,
          "BODY_TOO_LARGE",
          "The request is too large.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(merged));
  } catch {
    throw new AccessError(
      400,
      "INVALID_JSON",
      "The request is not valid JSON.",
    );
  }
}
