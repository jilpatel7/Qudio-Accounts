import { clientDetails } from "@/server/clients/reads";
import { updateClient } from "@/server/clients/writes";
import { clientError } from "@/server/clients/response";
import { readMutationBody } from "@/server/http";
type Context = { params: Promise<{ firmId: string; clientId: string }> };
export const runtime = "nodejs";
export async function GET(request: Request, { params }: Context) {
  try {
    const { firmId, clientId } = await params,
      data = await clientDetails(request.headers, firmId, clientId);
    return Response.json(
      {
        client: data.client,
        contacts: data.contacts,
        assigned: data.assigned,
        canManage: data.canManage,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
export async function PATCH(request: Request, { params }: Context) {
  try {
    const input = await readMutationBody(request),
      { firmId, clientId } = await params;
    return Response.json(
      { client: await updateClient(request.headers, firmId, clientId, input) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
