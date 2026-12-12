import { headers } from "next/headers";
import { requireClientPortalAccess } from "@/server/portal/access";
import { portalPage } from "@/server/portal/pages";
import { PortalShell } from "@/components/portal/shell";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ firmId: string; clientId: string }>;
}) {
  const { firmId, clientId } = await params;
  const context = await portalPage(
    requireClientPortalAccess(await headers(), firmId, clientId),
  );
  return <PortalShell context={context}>{children}</PortalShell>;
}
