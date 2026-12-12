import "server-only";
import { createHash } from "node:crypto";
import { MAX_FILE_BYTES, validateDocumentFile } from "@/lib/document-files";
import { readBoundedBody } from "../http";
import { AccessError } from "../access";

export async function readDocumentUpload(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;"))
    throw new AccessError(
      415,
      "MULTIPART_REQUIRED",
      "Choose a file to upload.",
    );
  const bytes = await readBoundedBody(request, MAX_FILE_BYTES + 65_536);
  let form: FormData;
  try {
    form = await new Response(bytes, {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    throw new AccessError(
      400,
      "INVALID_UPLOAD",
      "The upload could not be read.",
    );
  }
  const file = form.get("file");
  if (!(file instanceof File) || form.getAll("file").length !== 1)
    throw new AccessError(
      400,
      "ONE_FILE_REQUIRED",
      "Choose one file at a time.",
    );
  const contents = new Uint8Array(await file.arrayBuffer());
  return {
    form,
    contents,
    profile: validateDocumentFile(file.name, contents),
    checksum: createHash("sha256").update(contents).digest("hex"),
  };
}
