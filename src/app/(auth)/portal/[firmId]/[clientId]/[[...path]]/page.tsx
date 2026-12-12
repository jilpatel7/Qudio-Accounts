import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireClientPortalAccess } from "@/server/portal/access";
import { portalPage } from "@/server/portal/pages";
import { publicationDestination } from "@/server/portal/reads";
import {
  PortalOverview,
  PortalDirectory,
  PortalFileList,
  PortalHeading,
  PortalRequestDetail,
  PortalWorkDetail,
  PortalUpdates,
} from "@/components/portal/views";
import { PortalInvoiceView } from "@/components/portal/invoice";
import type { OperationSearch } from "@/server/operations/reads";
import { portalBase } from "@/lib/portal";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string; clientId: string; path?: string[] }>;
  searchParams: Promise<OperationSearch>;
}) {
  const { firmId, clientId, path = [] } = await params,
    search = await searchParams,
    h = await headers();
  const context = await portalPage(
      requireClientPortalAccess(h, firmId, clientId),
    ),
    [section, id] = path;
  if (!path.length) return portalPage(PortalOverview({ context }));
  if (path.length === 1) {
    if (["requests", "work", "billing"].includes(section))
      return portalPage(PortalDirectory({ context, section, search }));
    if (section === "documents")
      return (
        <>
          <PortalHeading
            title="Your documents."
            description="Files you submitted and exact versions your firm has shared."
          />
          {await portalPage(PortalFileList({ context, search }))}
        </>
      );
    if (section === "notifications")
      return portalPage(PortalUpdates({ context, search }));
  }
  if (path.length === 2) {
    if (section === "requests")
      return portalPage(PortalRequestDetail({ context, id, search }));
    if (section === "work")
      return portalPage(PortalWorkDetail({ context, id }));
    if (section === "billing")
      return portalPage(PortalInvoiceView({ context, id, search }));
    if (section === "updates") {
      const row = await portalPage(
          publicationDestination(h, firmId, clientId, id),
        ),
        base = portalBase(firmId, clientId);
      redirect(
        row.workId
          ? `${base}/work/${row.workId}`
          : row.requestId
            ? `${base}/requests/${row.requestId}`
            : row.invoiceId
              ? `${base}/billing/${row.invoiceId}`
              : `${base}/documents`,
      );
    }
  }
  notFound();
}
