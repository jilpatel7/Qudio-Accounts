import { ComplianceView } from "@/components/management/compliance-view";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId } = await params;
  return <ComplianceView firmId={firmId} search={await searchParams} />;
}
