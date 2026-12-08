import { uploadLogo, logoResponse } from "@/server/settings";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(await uploadLogo(request, firmId), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return operationError(e);
  }
}
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return await logoResponse(request.headers, firmId);
  } catch (e) {
    return operationError(e);
  }
}
