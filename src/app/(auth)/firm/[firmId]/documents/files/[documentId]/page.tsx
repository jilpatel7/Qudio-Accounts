import { FileDetail } from "@/components/operations/file-detail";
import type { OperationSearch } from "@/server/operations/reads";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; documentId: string }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, documentId } = await params;
  return (
    <FileDetail firmId={firmId} id={documentId} search={await searchParams} />
  );
}
