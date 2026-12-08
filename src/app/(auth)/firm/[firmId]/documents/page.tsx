import type { Metadata } from "next";
import { DocumentDirectory } from "@/components/operations/directories";
import type { OperationSearch } from "@/server/operations/reads";
export const metadata: Metadata = { title: "Documents | Qudio Accounts" };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId } = await params;
  return <DocumentDirectory firmId={firmId} search={await searchParams} />;
}
