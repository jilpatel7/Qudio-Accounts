import { ComplianceView } from "@/components/management/compliance-view";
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
    <ComplianceView
      firmId={firmId}
      clientId={clientId}
      search={await searchParams}
    />
  );
}
