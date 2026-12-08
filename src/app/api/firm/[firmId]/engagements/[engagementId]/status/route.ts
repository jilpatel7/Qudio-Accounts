import { setEngagementStatus } from "@/server/operations/engagements";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; engagementId: string }> },
) {
  try {
    const { firmId, engagementId } = await params;
    return Response.json(
      {
        record: await setEngagementStatus(
          request.headers,
          firmId,
          engagementId,
          await readMutationBody(request),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
