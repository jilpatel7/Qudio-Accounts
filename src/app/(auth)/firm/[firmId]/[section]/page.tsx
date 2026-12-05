import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Layers3 } from "lucide-react";
import { firmPageContext } from "@/server/page-access";
import { workspaceModules } from "@/components/workspace/modules";
import { WorkspaceIcon } from "@/components/workspace/icons";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ firmId: string; section: string }>;
}) {
  const { section } = await params;
  const module = workspaceModules.find((item) => item.slug === section);
  return { title: `${module?.label ?? "Workspace"} | Qudio Accounts` };
}
export default async function WorkspaceModulePage({
  params,
}: {
  params: Promise<{ firmId: string; section: string }>;
}) {
  const { firmId, section } = await params;
  await firmPageContext(firmId);
  const module = workspaceModules.find(
    (item) => item.slug === section && !item.available,
  );
  if (!module || !("features" in module)) notFound();
  return (
    <>
      <div className="ws-page-heading">
        <div>
          <span className="ws-eyebrow">YOUR PRACTICE, CONNECTED</span>
          <h1>{module.label}</h1>
          <p>{module.description}</p>
        </div>
        <span className="ws-badge">Coming soon</span>
      </div>
      <section className="ws-panel ws-module-intro">
        <span className="ws-module-icon">
          <WorkspaceIcon name={module.icon} size={38} />
        </span>
        <span className="ws-eyebrow">A PLACE FOR WHAT COMES NEXT</span>
        <h2>
          {section === "clients"
            ? "Every client. One clear picture."
            : `A clearer way to manage ${module.label.toLowerCase()}.`}
        </h2>
        <p>
          This part of your workspace is not available yet. Your firm and
          account are ready; this module will bring together:
        </p>
        <ul>
          {module.features.map((feature) => (
            <li key={feature}>
              <Check size={16} />
              {feature}
            </li>
          ))}
        </ul>
        <Link href={`/firm/${firmId}`} className="ws-button ws-button-primary">
          Back to dashboard
        </Link>
      </section>
      <div className="ws-inline-note">
        <Layers3 size={23} />
        <div>
          <strong>Connected to your clients.</strong>
          <p>
            When available, these operations will also appear within the
            relevant client's detail tabs.
          </p>
        </div>
      </div>
    </>
  );
}
