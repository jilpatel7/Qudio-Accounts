import { revokeGrant } from "@/server/management/invitations";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; grantId: string }> },
) {
  try {
    const { firmId, grantId } = await params;
    const result = await revokeGrant(
      request.headers,
      firmId,
      grantId,
      await readMutationBody(request),
    );
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return operationError(error);
  }
}
