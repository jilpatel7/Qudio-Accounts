import { saveRule } from "@/server/automation/rules";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string; ruleId: string }> },
) {
  try {
    const { firmId, ruleId } = await params;
    return Response.json(
      await saveRule(
        request.headers,
        firmId,
        ruleId,
        await readMutationBody(request, 16384),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
