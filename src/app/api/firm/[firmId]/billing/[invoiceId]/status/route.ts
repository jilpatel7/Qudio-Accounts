import { issueOrVoidInvoice } from "@/server/billing/writes";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string; invoiceId: string }> },
) {
  try {
    const { firmId, invoiceId } = await params;
    return Response.json(
      await issueOrVoidInvoice(
        request.headers,
        firmId,
        invoiceId,
        await readMutationBody(request, 65536),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
