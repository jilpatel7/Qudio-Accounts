import { changeMember } from "@/server/management/team";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export const runtime = "nodejs";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string; memberId: string }> },
) {
  try {
    const { firmId, memberId } = await params;
    const result = await changeMember(
      request.headers,
      firmId,
      memberId,
      await readMutationBody(request),
    );
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return operationError(error);
  }
}
