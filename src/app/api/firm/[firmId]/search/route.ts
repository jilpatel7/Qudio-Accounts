import { searchRecords } from "@/server/search";
import { operationError } from "@/server/operations/response";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    const query = new URL(request.url).searchParams;
    const result = await searchRecords(request.headers, firmId, {
      q: query.get("q") ?? "",
      page: query.get("page") ?? "1",
    });
    return Response.json(
      {
        records: result.records,
        page: result.page,
        pages: result.pages,
        total: result.total,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return operationError(error);
  }
}
