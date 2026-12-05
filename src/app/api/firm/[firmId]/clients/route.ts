import { listClients } from "@/server/clients/reads";
import { createClient } from "@/server/clients/writes";
import { clientError } from "@/server/clients/response";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params,
      query = new URL(request.url).searchParams;
    return Response.json(
      await listClients(request.headers, firmId, Object.fromEntries(query)),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const input = await readMutationBody(request),
      { firmId } = await params;
    return Response.json(
      { client: await createClient(request.headers, firmId, input) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
