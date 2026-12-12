import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { portalBusinesses } from "@/server/portal/access";
import { portalPage } from "@/server/portal/pages";
import { portalBase } from "@/lib/portal";
import { SignOutButton } from "@/components/auth/sign-out-button";
export const dynamic = "force-dynamic";
export default async function Page() {
  const businesses = await portalPage(portalBusinesses(await headers()));
  if (businesses.length === 1)
    redirect(portalBase(businesses[0].firmId, businesses[0].clientId));
  return (
    <main className="pt-chooser">
      <span className="pt-eyebrow">QUDIO CLIENT SPACE</span>
      <h1>
        {businesses.length
          ? "Choose your business."
          : "No client access available."}
      </h1>
      <p>
        {businesses.length
          ? "Open a business shared by your CA firm."
          : "Use your invitation link to accept access, or contact your CA firm for a new invitation."}
      </p>
      <div className="pt-cards">
        {businesses.map((b) => (
          <Link
            className="pt-card"
            key={`${b.firmId}:${b.clientId}`}
            href={portalBase(b.firmId, b.clientId)}
          >
            <strong>{b.name}</strong>
            <p>{b.firmName}</p>
            <span>Open client space →</span>
          </Link>
        ))}
      </div>
      {businesses.length === 100 && (
        <p>
          Showing the first 100 businesses. Open your firm's invitation link for
          other authorized businesses.
        </p>
      )}
      <Link href="/app">Your account</Link>
      <SignOutButton />
    </main>
  );
}
