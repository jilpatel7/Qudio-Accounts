import { beginAuthenticatorEnrollment } from "@/server/auth/enrollment";
import { accessResponse } from "@/server/access";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    await readMutationBody(request);
    return Response.json(await beginAuthenticatorEnrollment(request.headers), {
      headers: {
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    return accessResponse(error);
  }
}
