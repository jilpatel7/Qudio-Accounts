import { getAuth } from "@/server/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { accessResponse } from "@/server/access";
import {
  recordMfaVerification,
  recordPasswordVerification,
  rotateMfaEnrollment,
} from "@/server/auth/mfa-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  if (process.env.NODE_ENV !== "production") {
    const headers = new Headers(request.headers);
    headers.set("x-qudio-local-client", "127.0.0.1");
    request = new Request(request, { headers });
  }
  let response: Response | undefined;
  try {
    const handlers = toNextJsHandler(getAuth());
    response =
      request.method === "GET"
        ? await handlers.GET(request)
        : await handlers.POST(request);
    // Only the server's canonical auth hook supplies this operation marker.
    const operation = response.headers.get("x-qudio-auth-operation");
    response.headers.delete("x-qudio-auth-operation");
    if (response.ok && operation === "/sign-in/email")
      await recordPasswordVerification(request, response);
    if (response.ok && operation === "/two-factor/disable")
      await rotateMfaEnrollment(
        request,
        response,
        operation === "/two-factor/disable",
      );
    if (
      response.ok &&
      (operation === "/two-factor/verify-totp" ||
        operation === "/two-factor/verify-backup-code")
    ) {
      if (!(await recordMfaVerification(request, response)))
        throw new Error("Security verification did not finish.");
    }
  } catch (error) {
    const failed = accessResponse(error);
    // Preserve library cookie rotation even if recording the application proof fails closed.
    for (const cookie of response?.headers.getSetCookie() ?? [])
      failed.headers.append("Set-Cookie", cookie);
    response = failed;
  }
  // Internal hook metadata never leaves this server boundary, including error responses.
  response.headers.delete("x-qudio-auth-operation");
  response.headers.delete("x-qudio-mfa-replacement-proof");
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export { handle as GET, handle as POST };
