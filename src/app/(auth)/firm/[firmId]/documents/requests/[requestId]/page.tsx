import { RequestDetail } from "@/components/operations/request-detail";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; requestId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, requestId } = await params;
  return (
    <RequestDetail firmId={firmId} id={requestId} search={await searchParams} />
  );
}
