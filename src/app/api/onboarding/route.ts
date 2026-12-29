import { accessResponse } from "@/server/access";
import { readMutationBody } from "@/server/http";
import { readOnboarding, updateOnboarding } from "@/server/onboarding";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    return Response.json(await readOnboarding(request), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return accessResponse(error);
  }
}
export async function POST(request: Request) {
  try {
    return Response.json(
      await updateOnboarding(request, await readMutationBody(request, 1024)),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return accessResponse(error);
  }
}
