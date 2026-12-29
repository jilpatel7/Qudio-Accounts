"use client";
import { WorkspaceSwitcher, type WorkspaceChoice } from "./workspace-switcher";
import { WorkspaceSearch } from "./workspace-search";
import {
  OnboardingChecklist,
  OnboardingHelp,
  OnboardingProvider,
} from "@/components/onboarding/onboarding";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AttentionCounts } from "@/server/navigation-counts";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Menu,
  Search,
  X,
} from "lucide-react";
import { QudioMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { WorkspaceIcon } from "./icons";
import { displayRole, initials, workspaceModules } from "./modules";

type Props = {
  firm: {
    id: string;
    name: string;
    practiceType: string;
    role: string;
    hasLogo?: boolean;
    logoVersion?: number;
  };
  workspaces: WorkspaceChoice[];
  account: { name: string; email: string };
  attentionCounts: AttentionCounts;
  activity: { id: string; title: string; time: string }[];
  children: React.ReactNode;
};

export function WorkspaceShell({
  firm,
  workspaces,
  account,
  attentionCounts,
  activity,
  children,
}: Props) {
  const pathname = usePathname();
  const base = `/firm/${firm.id}`;
  const current =
    workspaceModules.find((item) =>
      item.slug
        ? pathname.startsWith(`${base}/${item.slug}`)
        : pathname === base,
    ) ?? workspaceModules[0];
  const mobile = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLDialogElement>(null);
  const [headerMenu, setHeaderMenu] = useState<"profile" | "activity" | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState(attentionCounts);
  useEffect(() => setCounts(attentionCounts), [attentionCounts]);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function refreshCounts() {
      if (loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        const response = await fetch(`/api/firm/${firm.id}/attention`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if ([401, 403, 404].includes(response.status)) {
          if (!controller.signal.aborted)
            setCounts({ work: 0, compliance: 0, billing: 0, notifications: 0 });
          return;
        }
        if (response.ok) {
          const result: AttentionCounts = await response.json();
          if (!controller.signal.aborted) setCounts(result);
        }
      } catch {
        /* Keep the last known counts on a temporary connection failure. */
      } finally {
        loading = false;
      }
    }
    void refreshCounts();
    const interval = window.setInterval(refreshCounts, 60_000);
    window.addEventListener("focus", refreshCounts);
    document.addEventListener("visibilitychange", refreshCounts);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshCounts);
      document.removeEventListener("visibilitychange", refreshCounts);
    };
  }, [firm.id, pathname, attentionCounts]);
  const badges: Partial<
    Record<string, { count: number; label: string; urgent?: boolean }>
  > = {
    work: { count: counts.work, label: "pending work items" },
    compliance: {
      count: counts.compliance,
      label: "overdue filing and statutory deadlines",
      urgent: true,
    },
    billing: { count: counts.billing, label: "invoices with unpaid balances" },
    notifications: {
      count: counts.notifications,
      label: "unread notifications",
    },
  };

  const permittedModules = workspaceModules.filter(
    (item) =>
      !["billing", "automations"].includes(item.slug) ||
      ["owner", "admin"].includes(firm.role),
  );
  function openSearch() {
    setQuery("");
    if (!search.current?.open) search.current?.showModal();
  }
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setHeaderMenu(null);
    mobile.current?.close();
    search.current?.close();
  }, [pathname]);

  function navigation() {
    return (
      <>
        <WorkspaceSwitcher
          firm={firm}
          workspaces={workspaces}
          onSwitch={() => mobile.current?.close()}
        />
        <nav className="ws-nav" aria-label="Firm navigation">
          {["Workspace", "Practice", "Manage"].map((group) => (
            <div className="ws-nav-group" key={group}>
              <p>{group}</p>
              <ul>
                {permittedModules
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const badge = badges[item.slug];
                    return (
                      <li key={item.slug}>
                        <Link
                          href={item.slug ? `${base}/${item.slug}` : base}
                          aria-label={item.label}
                          title={item.label}
                          data-tour={`panel-${item.slug || "dashboard"}`}
                          aria-current={
                            current.slug === item.slug ? "page" : undefined
                          }
                          onClick={() => mobile.current?.close()}
                        >
                          <WorkspaceIcon name={item.icon} />
                          <span>{item.label}</span>
                          {badge && badge.count > 0 ? (
                            <small
                              className={`ws-nav-count${badge.urgent ? " ws-nav-count-alert" : ""}`}
                              title={`${badge.count} ${badge.label}`}
                              aria-label={`${badge.count} ${badge.label}`}
                            >
                              {badge.count > 99 ? "99+" : badge.count}
                            </small>
                          ) : !item.available ? (
                            <small className="ws-nav-soon">Soon</small>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </nav>
      </>
    );
  }
  return (
    <OnboardingProvider firmId={firm.id}>
      <SidebarProvider className="ws-shell">
        <a href="#workspace-main" className="ws-skip">
          Skip to content
        </a>
        <Sidebar className="ws-sidebar" id="workspace-sidebar">
          <Link
            className="ws-brand"
            href={base}
            aria-label="Qudio Accounts home"
            title="Qudio Accounts"
          >
            <QudioMark />
            <span>
              Qudio <span>Accounts</span>
            </span>
          </Link>
          {navigation()}
        </Sidebar>
        <SidebarInset className="ws-stage">
          <header className="ws-topbar">
            <div className="ws-breadcrumb">
              <SidebarTrigger />
              <button
                className="ws-icon-button ws-menu-toggle"
                type="button"
                aria-label="Open navigation"
                data-tour="mobile-navigation"
                onClick={() => mobile.current?.showModal()}
              >
                <Menu size={21} />
              </button>
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>{current.label}</strong>
            </div>
            <div className="ws-topbar-actions">
              <OnboardingHelp />
              <button
                type="button"
                className="ws-search-trigger"
                onClick={openSearch}
              >
                <Search size={16} />
                <span>Search your workspace...</span>
                <kbd>Ctrl K</kbd>
              </button>
              <DropdownMenu
                modal={false}
                open={headerMenu === "activity"}
                onOpenChange={(open) =>
                  setHeaderMenu((current) =>
                    open ? "activity" : current === "activity" ? null : current,
                  )
                }
              >
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="ws-icon-button"
                    aria-label="Workspace activity"
                  >
                    <Bell size={19} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="ws-activity-menu">
                  <DropdownMenuLabel className="ws-activity-title">
                    Workspace activity
                  </DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                    <Link href={`${base}/notifications`}>
                      Open notification inbox
                    </Link>
                  </DropdownMenuItem>
                  {activity.length ? (
                    activity.map((item) => (
                      <div className="ws-notification" key={item.id}>
                        <span className="ws-small-icon">
                          <Check size={14} />
                        </span>
                        <div>
                          <strong>{item.title}</strong>
                          <small>{item.time}</small>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p>No workspace updates yet.</p>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              <span className="ws-topbar-divider" />
              <DropdownMenu
                modal={false}
                open={headerMenu === "profile"}
                onOpenChange={(open) =>
                  setHeaderMenu((current) =>
                    open ? "profile" : current === "profile" ? null : current,
                  )
                }
              >
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="ws-profile-trigger"
                    aria-label="Open profile menu"
                  >
                    <span className="ws-avatar">{initials(account.name)}</span>
                    <span className="ws-profile-label">
                      <strong>{account.name}</strong>
                      <small>{displayRole(firm.role)}</small>
                    </span>
                    <ChevronDown size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="ws-profile-menu">
                  <DropdownMenuLabel className="ws-profile-identity">
                    <strong>{account.name}</strong>
                    <span className="ws-account-email">{account.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href={`${base}/settings`}>Firm settings</Link>
                  </DropdownMenuItem>
                  <SignOutButton menuItem />
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main id="workspace-main" className="ws-content" tabIndex={-1}>
            <OnboardingChecklist />
            {children}
          </main>
          <footer className="ws-footer">
            <span>
              Qudio Accounts <span aria-hidden="true">/</span> A clearer way to
              run your practice.
            </span>
          </footer>
        </SidebarInset>
        <dialog
          className="ws-mobile-menu"
          ref={mobile}
          aria-label="Firm navigation"
          onClick={(event) => {
            if (event.target === event.currentTarget) mobile.current?.close();
          }}
        >
          <div className="ws-mobile-inner">
            <div className="ws-mobile-heading">
              <span className="ws-brand">
                <QudioMark />
                Qudio Accounts
              </span>
              <button
                className="ws-icon-button"
                type="button"
                aria-label="Close navigation"
                onClick={() => mobile.current?.close()}
              >
                <X size={20} />
              </button>
            </div>
            {navigation()}
          </div>
        </dialog>
        <WorkspaceSearch
          firmId={firm.id}
          role={firm.role}
          dialog={search}
          query={query}
          onQueryChange={setQuery}
        />
      </SidebarProvider>
    </OnboardingProvider>
  );
}
