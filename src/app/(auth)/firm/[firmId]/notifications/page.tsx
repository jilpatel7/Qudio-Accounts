import { NotificationView } from "@/components/management/automation-view";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId } = await params;
  return <NotificationView firmId={firmId} search={await searchParams} />;
}
