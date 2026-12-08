import { clientImport } from "@/server/client-import";
import { requireManager } from "@/server/management/access";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
import { exportCSV, importHeaders } from "@/lib/client-import";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await clientImport(
        request.headers,
        firmId,
        await readMutationBody(request, 524288),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    await requireManager(request.headers, firmId);
    return new Response(
      exportCSV(importHeaders, [
        [
          "Example Associates",
          "business",
          "",
          "",
          "accounts@example.test",
          "",
          "Address line 1",
        ],
      ]),
      {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=qudio-client-import.csv",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (e) {
    return operationError(e);
  }
}
