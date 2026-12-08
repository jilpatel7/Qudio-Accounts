import { acceptInvitation } from "@/server/management/invitations";
import { readMutationBody } from "@/server/http";
import { objectInput } from "@/lib/client-validation";
import { operationError } from "@/server/operations/response";
export async function POST(request: Request) {
  try {
    const { token } = objectInput(await readMutationBody(request));
    if (typeof token !== "string")
      return Response.json(
        { error: "This invitation is unavailable." },
        { status: 400 },
      );
    return Response.json(await acceptInvitation(request.headers, token), {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie":
          "qudio.pending-invitation=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
      },
    });
  } catch (e) {
    return operationError(e);
  }
}
