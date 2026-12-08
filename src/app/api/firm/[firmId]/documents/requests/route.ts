import { listRequests } from "@/server/operations/reads";
import { operationError } from "@/server/operations/response";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await listRequests(
        request.headers,
        firmId,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
