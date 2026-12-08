import { changeInvitation } from "@/server/management/invitations";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export const runtime = "nodejs";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ firmId: string; invitationId: string }> },
) {
  try {
    const { firmId, invitationId } = await params;
    const result = await changeInvitation(
      request.headers,
      firmId,
      invitationId,
      await readMutationBody(request),
    );
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return operationError(error);
  }
}
