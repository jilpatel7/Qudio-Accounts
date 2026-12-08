import { reversePayment } from "@/server/billing/writes";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ firmId: string; invoiceId: string; paymentId: string }>;
  },
) {
  try {
    const { firmId, invoiceId, paymentId } = await params;
    return Response.json(
      await reversePayment(
        request.headers,
        firmId,
        invoiceId,
        paymentId,
        await readMutationBody(request, 65536),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
