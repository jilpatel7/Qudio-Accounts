import { saveDeadline } from "@/server/compliance";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await saveDeadline(
        request.headers,
        firmId,
        null,
        await readMutationBody(request, 16384),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
