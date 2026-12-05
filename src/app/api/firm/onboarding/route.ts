import { createFirstFirm } from "@/server/firms";
import { accessResponse } from "@/server/access";
import { readMutationBody } from "@/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await readMutationBody(request);
    const firm = await createFirstFirm(request.headers, body);
    return Response.json(
      { firm },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return accessResponse(error);
  }
}
