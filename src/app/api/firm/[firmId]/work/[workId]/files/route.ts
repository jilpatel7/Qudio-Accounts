import { uploadDocument } from "@/server/operations/uploads";
import { operationError } from "@/server/operations/response";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; workId: string }> },
) {
  try {
    const { firmId, workId } = await params;
    return Response.json(await uploadDocument(request, firmId, workId), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return operationError(error);
  }
}
