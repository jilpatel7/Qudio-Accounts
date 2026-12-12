"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function PortalNavigation({ base }: { base: string }) {
  const pathname = usePathname();
  return (
    <nav className="pt-nav pt-no-print" aria-label="Client portal">
      {[
        ["", "Overview"],
        ["requests", "Requests"],
        ["work", "Work"],
        ["documents", "Documents"],
        ["billing", "Invoices"],
        ["notifications", "Updates"],
      ].map(([path, label]) => {
        const href = `${base}${path ? `/${path}` : ""}`,
          active =
            pathname === href || (!!path && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={path}
            href={href}
            aria-current={active ? "page" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
