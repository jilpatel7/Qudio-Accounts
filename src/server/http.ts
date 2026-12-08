import "server-only";
import { AccessError } from "./access";
import { getServerConfig } from "./config";
export function requireMutationOrigin(request: Request) {
  if (request.headers.get("origin") !== getServerConfig().authOrigin)
    throw new AccessError(
      403,
      "INVALID_ORIGIN",
      "This request is not allowed.",
    );
}
export async function readBoundedBody(request: Request, maxBytes: number) {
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
      if (size > maxBytes) {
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
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}
export async function readMutationBody(
  request: Request,
  maxBytes = 4096,
): Promise<unknown> {
  requireMutationOrigin(request);
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new AccessError(415, "JSON_REQUIRED", "Send a JSON request.");
  const body = await readBoundedBody(request, maxBytes);
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new AccessError(
      400,
      "INVALID_JSON",
      "The request is not valid JSON.",
    );
  }
}
