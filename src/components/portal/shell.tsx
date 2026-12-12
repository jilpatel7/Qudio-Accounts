import Link from "next/link";
import { QudioMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { portalBase } from "@/lib/portal";
import type { PortalContext } from "@/server/portal/access";
import { PortalNavigation } from "./navigation";
export function PortalShell({
  context,
  children,
}: {
  context: PortalContext;
  children: React.ReactNode;
}) {
  const base = portalBase(context.firmId, context.clientId);
  return (
    <div className="pt-app">
      <header className="pt-header pt-no-print">
        <Link href={base} className="pt-brand">
          <QudioMark />
          <span>
            {context.firmName}
            <small>Your client space</small>
          </span>
        </Link>
        <div className="pt-account">
          <Link href="/portal">Switch business</Link>
          <SignOutButton destination="/portal/login" />
        </div>
      </header>
      <div className="pt-business pt-no-print">
        <span>
          {context.hasLogo && (
            <img width={36} height={36} src={`/api${base}/logo`} alt="" />
          )}
          <strong>{context.name}</strong>
        </span>
        <small>{context.account.user.email}</small>
      </div>
      <PortalNavigation base={base} />
      <main className="pt-main">{children}</main>
      <footer className="pt-footer pt-no-print">
        Need help? Contact {context.firmName}.
        {context.email && (
          <>
            {" "}
            <a href={`mailto:${context.email}`}>{context.email}</a>
          </>
        )}
        {context.phone && <> · {context.phone}</>}
      </footer>
    </div>
  );
}
