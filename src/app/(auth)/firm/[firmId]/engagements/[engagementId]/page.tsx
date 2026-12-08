import { EngagementDetail } from "@/components/operations/engagement-detail";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; engagementId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, engagementId } = await params;
  return (
    <EngagementDetail
      firmId={firmId}
      id={engagementId}
      search={await searchParams}
    />
  );
}
