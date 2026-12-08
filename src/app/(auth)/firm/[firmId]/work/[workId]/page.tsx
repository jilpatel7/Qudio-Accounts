import { WorkDetail } from "@/components/operations/work-detail";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; workId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, workId } = await params;
  return <WorkDetail firmId={firmId} id={workId} search={await searchParams} />;
}
