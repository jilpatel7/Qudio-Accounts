import { archiveClient } from "@/server/clients/writes";
import { clientError } from "@/server/clients/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; clientId: string }> },
) {
  try {
    const input = await readMutationBody(request),
      { firmId, clientId } = await params;
    return Response.json(
      { client: await archiveClient(request.headers, firmId, clientId, input) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
