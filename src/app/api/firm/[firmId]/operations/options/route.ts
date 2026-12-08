import { peopleOptions } from "@/server/operations/details";
import { listClients } from "@/server/clients/reads";
import { listEngagements, listWork } from "@/server/operations/reads";
import { operationError } from "@/server/operations/response";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    const search = Object.fromEntries(new URL(request.url).searchParams);
    let data;
    switch (search.type) {
      case "clients": {
        const result = await listClients(request.headers, firmId, {
          ...search,
          status: "active",
        });
        data = {
          ...result,
          records: result.records.map((r) => ({
            id: r.id,
            label: r.name,
            detail: r.kind,
          })),
        };
        break;
      }
      case "engagements": {
        const result = await listEngagements(request.headers, firmId, {
          ...search,
          status: "active",
        });
        data = {
          ...result,
          records: result.records.map((r) => ({
            id: r.id,
            label: r.name,
            detail: r.clientName,
            clientId: r.clientId,
          })),
        };
        break;
      }
      case "work": {
        const result = await listWork(request.headers, firmId, {
          ...search,
          openOnly: "true",
        });
        data = {
          ...result,
          records: result.records.map((r) => ({
            id: r.id,
            label: r.title,
            detail: r.clientName + " / " + r.period,
            clientId: r.clientId,
          })),
        };
        break;
      }
      case "people":
        data = await peopleOptions(request.headers, firmId, search);
        break;
      default:
        return Response.json(
          { error: { message: "Choose a supported list." } },
          { status: 400 },
        );
    }
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return operationError(error);
  }
}
