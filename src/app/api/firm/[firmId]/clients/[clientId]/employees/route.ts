import { eligibleEmployees } from "@/server/clients/assignments";
import { clientError } from "@/server/clients/response";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string; clientId: string }> },
) {
  try {
    const { firmId, clientId } = await params,
      query = new URL(request.url).searchParams;
    return Response.json(
      await eligibleEmployees(
        request.headers,
        firmId,
        clientId,
        query.get("q") ?? "",
        query.get("page") ?? "1",
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return clientError(error);
  }
}
