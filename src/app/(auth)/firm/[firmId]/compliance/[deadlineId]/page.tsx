import { ComplianceDetail } from "@/components/management/compliance-view";
export default async function Page({
  params,
}: {
  params: Promise<{ firmId: string; deadlineId: string }>;
}) {
  const { firmId, deadlineId } = await params;
  return <ComplianceDetail firmId={firmId} id={deadlineId} />;
}
