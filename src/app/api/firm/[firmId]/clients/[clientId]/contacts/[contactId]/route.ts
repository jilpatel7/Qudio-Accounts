import { saveContact, deleteContact } from "@/server/clients/contacts";
import { clientError } from "@/server/clients/response";
import { readMutationBody } from "@/server/http";
type Context = {
  params: Promise<{ firmId: string; clientId: string; contactId: string }>;
};
export const runtime = "nodejs";
export async function PATCH(request: Request, { params }: Context) {
  try {
    const input = await readMutationBody(request),
      { firmId, clientId, contactId } = await params;
    return Response.json(
      {
        contact: await saveContact(
          request.headers,
          firmId,
          clientId,
          input,
          contactId,
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
export async function DELETE(request: Request, { params }: Context) {
  try {
    const input = await readMutationBody(request),
      { firmId, clientId, contactId } = await params;
    return Response.json(
      await deleteContact(request.headers, firmId, clientId, contactId, input),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
