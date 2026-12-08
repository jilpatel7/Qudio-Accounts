import { listEngagements } from "@/server/operations/reads";
import { createEngagement } from "@/server/operations/engagements";
import { operationError } from "@/server/operations/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await listEngagements(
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
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      {
        engagement: await createEngagement(
          request.headers,
          firmId,
          await readMutationBody(request, 16384),
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
