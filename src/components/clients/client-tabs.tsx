"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clientSections } from "@/lib/client-sections";
export function ClientTabs({
  base,
  canManage = false,
}: {
  base: string;
  canManage?: boolean;
}) {
  const pathname = usePathname();
  return (
    <nav className="cl-tabs" aria-label="Client sections">
      {clientSections
        .filter((tab) => tab.slug !== "billing" || canManage)
        .map((tab) => (
          <Link
            key={tab.slug}
            href={tab.slug ? `${base}/${tab.slug}` : base}
            aria-current={
              pathname === (tab.slug ? `${base}/${tab.slug}` : base)
                ? "page"
                : undefined
            }
          >
            {tab.title}
            {!tab.live && <small>Soon</small>}
          </Link>
        ))}
    </nav>
  );
}
