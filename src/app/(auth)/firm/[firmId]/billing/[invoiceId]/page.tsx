import { InvoiceDetail } from "@/components/billing/billing-view";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; invoiceId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, invoiceId } = await params;
  return (
    <InvoiceDetail firmId={firmId} id={invoiceId} search={await searchParams} />
  );
}
