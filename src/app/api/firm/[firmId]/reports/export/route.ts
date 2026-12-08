import { workReport, collectionReport } from "@/server/reports";
import { exportCSV } from "@/lib/client-import";
import { operationError } from "@/server/operations/response";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params,
      search = Object.fromEntries(new URL(request.url).searchParams);
    let csv;
    if (search.view === "collections") {
      const data = await collectionReport(
        request.headers,
        firmId,
        search,
        true,
      );
      csv = exportCSV(
        [
          "Invoice",
          "Client",
          "Due",
          "Invoice INR",
          "Received INR",
          "Outstanding INR",
        ],
        data.records.map((r) => [
          r.number,
          r.clientName,
          r.dueDate,
          (r.total / 100).toFixed(2),
          (r.paid / 100).toFixed(2),
          (r.balance / 100).toFixed(2),
        ]),
      );
    } else {
      const data = await workReport(request.headers, firmId, search, true);
      csv = exportCSV(
        [
          "Work",
          "Client",
          "Period",
          "Assignee",
          "Target",
          "Statutory due",
          "Priority",
          "Status",
        ],
        data.records.map((r) => [
          r.title,
          r.clientName,
          r.period,
          r.assignee,
          r.targetDate,
          r.statutoryDate,
          r.priority,
          r.status,
        ]),
      );
    }
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename=qudio-${search.view === "collections" ? "collections" : "workload"}.csv`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return operationError(e);
  }
}
