import { saveInvoice } from "@/server/billing/writes";
import { readMutationBody } from "@/server/http";
import { operationError } from "@/server/operations/response";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await saveInvoice(
        request.headers,
        firmId,
        null,
        await readMutationBody(request, 65536),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}

import { billingDirectory } from "@/server/billing/reads";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ firmId: string }> },
) {
  try {
    const { firmId } = await params;
    return Response.json(
      await billingDirectory(
        request.headers,
        firmId,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return operationError(e);
  }
}
