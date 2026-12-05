import Link from "next/link";
import { notFound } from "next/navigation";
import { FolderClosed } from "lucide-react";
import { clientPageContext } from "@/server/clients/pages";
import { clientSections } from "@/lib/client-sections";
export default async function ClientFutureTab({
  params,
}: {
  params: Promise<{ firmId: string; clientId: string; tab: string }>;
}) {
  const { firmId, clientId, tab } = await params;
  await clientPageContext(firmId, clientId);
  const section = clientSections.find(
    (item) => item.slug === tab && !item.live,
  );
  if (!section) notFound();
  return (
    <section className="ws-panel cl-future-tab">
      <FolderClosed size={37} />
      <span className="ws-badge">Coming soon</span>
      <h2>{section.title}, connected to this client.</h2>
      <p>
        This tab will contain this client's {section.title.toLowerCase()} when
        that module is available. Client profiles, contacts and staff
        assignments are ready to use now.
      </p>
      <Link
        className="ws-button ws-button-white"
        href={`/firm/${firmId}/clients/${clientId}`}
      >
        Back to overview
      </Link>
    </section>
  );
}
