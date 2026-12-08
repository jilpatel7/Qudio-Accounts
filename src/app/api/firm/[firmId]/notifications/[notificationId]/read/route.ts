import { markNotification } from "@/server/automation/notifications";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; notificationId: string }> },
) {
  try {
    await readMutationBody(request);
    const { firmId, notificationId } = await params;
    return Response.json(
      await markNotification(request.headers, firmId, notificationId),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
