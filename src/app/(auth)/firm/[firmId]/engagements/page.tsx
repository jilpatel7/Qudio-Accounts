import type { Metadata } from "next";
import { EngagementDirectory } from "@/components/operations/directories";
import type { OperationSearch } from "@/server/operations/reads";
export const metadata: Metadata = { title: "Engagements | Qudio Accounts" };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId } = await params;
  return <EngagementDirectory firmId={firmId} search={await searchParams} />;
}
