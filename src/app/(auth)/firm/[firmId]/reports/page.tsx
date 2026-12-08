import { ReportsView } from "@/components/management/search-reports";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId } = await params;
  return <ReportsView firmId={firmId} search={await searchParams} />;
}
