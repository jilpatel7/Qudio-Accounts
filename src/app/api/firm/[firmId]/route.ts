import { requireFirm, updateFirm } from "@/server/firms";
import { readMutationBody } from "@/server/http";
import { accessResponse } from "@/server/access";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    const { workspace } = await requireFirm(request.headers, firmId);
    return Response.json(
      { firm: workspace },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return accessResponse(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const input = await readMutationBody(request);
    const { firmId } = await params;
    return Response.json(
      { firm: await updateFirm(request.headers, firmId, input) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return accessResponse(error);
  }
}
