import { savePreferences } from "@/server/settings";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await savePreferences(
        request.headers,
        firmId,
        await readMutationBody(request, 16384),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
