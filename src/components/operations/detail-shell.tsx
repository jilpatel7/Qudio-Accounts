import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
export function DetailHeader({
  back,
  backLabel,
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  back: string;
  backLabel: string;
  eyebrow: string;
  title: string;
  subtitle: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <>
      <Link className="op-back" href={back}>
        <ArrowLeft size={15} />
        {backLabel}
      </Link>
      <div className="ws-page-heading op-detail-heading">
        <div>
          <span className="ws-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <div className="op-subtitle">{subtitle}</div>
        </div>
        <div className="op-heading-actions">{actions}</div>
      </div>
    </>
  );
}
export function Details({ children }: { children: ReactNode }) {
  return <dl className="op-details">{children}</dl>;
}
export function Detail({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
export function ArchivedNotice({ archived }: { archived: boolean }) {
  return (
    archived && (
      <p className="op-notice">
        This client is archived. Its history remains available. Restore the
        client before making changes.
      </p>
    )
  );
}
