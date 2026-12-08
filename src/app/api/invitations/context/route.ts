import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
import { getServerConfig } from "@/server/config";
import { objectInput } from "@/lib/client-validation";
export async function POST(request: Request) {
  try {
    const { token, action } = objectInput(await readMutationBody(request));
    if (action === "clear")
      return Response.json(
        { ready: true },
        {
          headers: {
            "Cache-Control": "no-store",
            "Set-Cookie":
              "qudio.pending-invitation=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
          },
        },
      );
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
      return Response.json(
        { error: "This invitation is unavailable." },
        { status: 400 },
      );
    return Response.json(
      { ready: true },
      {
        headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": `qudio.pending-invitation=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=172800${getServerConfig().production ? "; Secure" : ""}`,
        },
      },
    );
  } catch (e) {
    return operationError(e);
  }
}
