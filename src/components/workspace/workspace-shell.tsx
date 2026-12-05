"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Command,
  Menu,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { QudioMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { WorkspaceIcon } from "./icons";
import { displayRole, initials, workspaceModules } from "./modules";

type Props = {
  firm: { id: string; name: string; practiceType: string; role: string };
  account: { name: string; email: string };
  memberCount: number;
  activity: { id: string; title: string; time: string }[];
  children: React.ReactNode;
};

export function WorkspaceShell({
  firm,
  account,
  memberCount,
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
  const profile = useRef<HTMLDetailsElement>(null);
  const updates = useRef<HTMLDetailsElement>(null);
  const [query, setQuery] = useState("");
  const filtered = workspaceModules.filter((item) =>
    `${item.label} ${item.description}`
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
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
    profile.current?.removeAttribute("open");
    updates.current?.removeAttribute("open");
    mobile.current?.close();
    search.current?.close();
  }, [pathname]);

  function navigation() {
    return (
      <>
        <Link
          href="/app"
          className="ws-firm-switch"
          onClick={() => mobile.current?.close()}
        >
          <span className="ws-firm-avatar">{initials(firm.name)}</span>
          <span>
            <strong>{firm.name}</strong>
            <small>
              {firm.practiceType === "solo" ? "Solo practice" : "Team practice"}
            </small>
          </span>
          <ChevronDown size={15} />
        </Link>
        <nav className="ws-nav" aria-label="Firm navigation">
          {["Workspace", "Practice", "Manage"].map((group) => (
            <div className="ws-nav-group" key={group}>
              <p>{group}</p>
              <ul>
                {workspaceModules
                  .filter((item) => item.group === group)
                  .map((item) => (
                    <li key={item.slug}>
                      <Link
                        href={item.slug ? `${base}/${item.slug}` : base}
                        aria-current={
                          current.slug === item.slug ? "page" : undefined
                        }
                        onClick={() => mobile.current?.close()}
                      >
                        <WorkspaceIcon name={item.icon} />
                        <span>{item.label}</span>
                        {item.slug === "team" ? (
                          <small className="ws-nav-count">{memberCount}</small>
                        ) : !item.available ? (
                          <small className="ws-nav-soon">Soon</small>
                        ) : null}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="ws-sidebar-security">
          <ShieldCheck size={19} />
          <div>
            <strong>A protected workspace</strong>
            <span>Your account has passed MFA.</span>
          </div>
          <Check size={14} />
        </div>
      </>
    );
  }
  return (
    <div className="ws-shell">
      <a href="#workspace-main" className="ws-skip">
        Skip to content
      </a>
      <aside className="ws-sidebar">
        <Link className="ws-brand" href={base}>
          <QudioMark />
          <span>
            Qudio <span>Accounts</span>
          </span>
        </Link>
        {navigation()}
      </aside>
      <div className="ws-stage">
        <header className="ws-topbar">
          <div className="ws-breadcrumb">
            <button
              className="ws-icon-button ws-menu-toggle"
              type="button"
              aria-label="Open navigation"
              onClick={() => mobile.current?.showModal()}
            >
              <Menu size={21} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{current.label}</strong>
          </div>
          <div className="ws-topbar-actions">
            <button
              type="button"
              className="ws-search-trigger"
              onClick={openSearch}
            >
              <Search size={16} />
              <span>Jump to a page...</span>
              <kbd>Ctrl K</kbd>
            </button>
            <details className="ws-header-popover" ref={updates}>
              <summary
                className="ws-icon-button"
                aria-label="Workspace activity"
              >
                <Bell size={19} />
              </summary>
              <div className="ws-popover">
                <h2>Workspace activity</h2>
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
              </div>
            </details>
            <span className="ws-topbar-divider" />
            <details className="ws-header-popover ws-profile" ref={profile}>
              <summary>
                <span className="ws-avatar">{initials(account.name)}</span>
                <span className="ws-profile-label">
                  <strong>{account.name}</strong>
                  <small>{displayRole(firm.role)}</small>
                </span>
                <ChevronDown size={14} />
              </summary>
              <div className="ws-popover ws-profile-menu">
                <strong>{account.name}</strong>
                <span className="ws-account-email">{account.email}</span>
                <Link href={`${base}/settings`}>Firm settings</Link>
                <Link href="/onboarding/security">Account security</Link>
                <Link href="/app">Switch workspace</Link>
                <SignOutButton />
              </div>
            </details>
          </div>
        </header>
        <main id="workspace-main" className="ws-content" tabIndex={-1}>
          {children}
        </main>
        <footer className="ws-footer">
          <span>
            Qudio Accounts <span aria-hidden="true">/</span> A clearer way to
            run your practice.
          </span>
          <Link href="/onboarding/security">
            <ShieldCheck size={14} />
            Account security
          </Link>
        </footer>
      </div>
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
      <dialog
        className="ws-search-dialog"
        ref={search}
        aria-labelledby="workspace-search-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) search.current?.close();
        }}
      >
        <div className="ws-search-heading">
          <Search size={20} />
          <label
            id="workspace-search-title"
            className="ws-visually-hidden"
            htmlFor="workspace-search"
          >
            Find a workspace page
          </label>
          <input
            id="workspace-search"
            placeholder="Where would you like to go?"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
          <button
            className="ws-icon-button"
            type="button"
            aria-label="Close search"
            onClick={() => search.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="ws-search-results">
          {filtered.length ? (
            filtered.map((item) => (
              <Link
                key={item.slug}
                href={item.slug ? `${base}/${item.slug}` : base}
                onClick={() => search.current?.close()}
              >
                <WorkspaceIcon name={item.icon} />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
                {!item.available && <span className="ws-badge">Soon</span>}
              </Link>
            ))
          ) : (
            <p>No pages found. Try another name.</p>
          )}
        </div>
        <div className="ws-search-hint">
          <Command size={13} />
          Navigate with Tab. Press Enter to open or Esc to close.
        </div>
      </dialog>
    </div>
  );
}
