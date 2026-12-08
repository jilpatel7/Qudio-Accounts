import { requireFirm } from "@/server/firms";
import { attentionCounts } from "@/server/navigation-counts";
import { operationError } from "@/server/operations/response";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    const context = await requireFirm(request.headers, firmId);
    return Response.json(await attentionCounts(context), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return operationError(error);
  }
}
