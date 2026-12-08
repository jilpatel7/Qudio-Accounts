import { BillingView } from "@/components/billing/billing-view";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; clientId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, clientId } = await params;
  return (
    <BillingView
      firmId={firmId}
      clientId={clientId}
      search={await searchParams}
    />
  );
}
