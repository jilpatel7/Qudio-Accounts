import { listMyFirms } from "@/server/firms";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { firmDashboard } from "@/server/dashboard";
import "@/components/workspace/workspace.css";
export default async function FirmLayout({
  params,
  children,
}: {
  params: Promise<{ firmId: string }>;
  children: React.ReactNode;
}) {
  const { firmId } = await params;
  const data = await firmDashboard(firmId);
  const workspaces = await listMyFirms(data.account.user.id);
  const format = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: data.workspace.timeZone,
  });
  return (
    <WorkspaceShell
      firm={{
        ...data.workspace,
        hasLogo: data.hasLogo,
        logoVersion: data.logoVersion,
      }}
      workspaces={workspaces}
      account={data.account.user}
      attentionCounts={data.attentionCounts}
      activity={data.activity.map((item) => ({
        id: item.id,
        title:
          item.action === "firm.created"
            ? "Firm workspace created"
            : "Firm details updated",
        time: format.format(item.createdAt),
      }))}
    >
      {children}
    </WorkspaceShell>
  );
}
