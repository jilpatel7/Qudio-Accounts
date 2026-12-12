import { savePublication } from "@/server/portal/publications";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await savePublication(
        request.headers,
        firmId,
        await readMutationBody(request, 12_288),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
