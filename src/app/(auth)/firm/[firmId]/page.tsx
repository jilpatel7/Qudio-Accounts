import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  Check,
  Clock3,
  ContactRound,
  FolderClosed,
  Leaf,
  ListChecks,
  Mail,
  ReceiptIndianRupee,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { QudioMark } from "@/components/brand";
import { firmDashboard } from "@/server/dashboard";
import { displayRole } from "@/components/workspace/modules";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard | Qudio Accounts" };
export default async function FirmDashboardPage({
  params,
}: {
  params: Promise<{ firmId: string }>;
}) {
  const { firmId } = await params;
  const { account, workspace, memberCount, clientSummary, activity } =
    await firmDashboard(firmId);
  const base = `/firm/${firmId}`;
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: workspace.timeZone,
    }).format(now),
  );
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: workspace.timeZone,
  }).format(now);
  const eventDate = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: workspace.timeZone,
  });
  const stats = [
    {
      title: ["owner", "admin"].includes(workspace.role)
        ? "Active clients"
        : "Assigned clients",
      value: String(clientSummary.active),
      detail: `${clientSummary.archived} archived`,
      icon: UsersRound,
      tone: "green",
      href: `${base}/clients`,
    },
    {
      title: "Team members",
      value: String(memberCount),
      detail: "Including your account",
      icon: ContactRound,
      tone: "blue",
      href: `${base}/team`,
    },
    {
      title: "Your practice",
      value: workspace.practiceType === "solo" ? "Solo" : "Team",
      detail: "One connected workspace",
      icon: Building2,
      tone: "amber",
      href: `${base}/settings`,
    },
    {
      title: "Your access",
      value: displayRole(workspace.role),
      detail: "Verified firm membership",
      icon: ShieldCheck,
      tone: "purple",
      href: "/onboarding/security",
    },
  ];
  return (
    <>
      <div className="ws-page-heading">
        <div>
          <span className="ws-eyebrow">YOUR DAILY OVERVIEW</span>
          <h1>
            {greeting}, {account.user.name.split(/\s+/)[0]}.
          </h1>
          <p>Make room for the work that matters.</p>
        </div>
        <span className="ws-date">
          <CalendarDays size={16} />
          {date}
        </span>
      </div>
      <section className="ws-welcome-banner">
        <div className="ws-welcome-copy">
          <span className="ws-welcome-label">
            <span className="ws-leaf">
              <Leaf size={14} />
            </span>{" "}
            A fresh start for your practice
          </span>
          <h2>
            Less chasing.
            <br />
            More clarity.
          </h2>
          <p>
            Your people, your clients, your practice.
            <br className="ws-desktop-break" /> A shared home for everything
            that comes next.
          </p>
          <div className="ws-banner-actions">
            <Link
              className="ws-button ws-button-primary"
              href={
                ["owner", "admin"].includes(workspace.role)
                  ? `${base}/clients/new`
                  : `${base}/clients`
              }
            >
              <UsersRound size={16} />
              {["owner", "admin"].includes(workspace.role)
                ? "Add a client"
                : "View clients"}
            </Link>
            <Link className="ws-button ws-button-white" href={`${base}/team`}>
              <UsersRound size={17} />
              Your team
            </Link>
          </div>
        </div>
        <div className="ws-practice-art" aria-hidden="true">
          <div className="ws-art-orbit ws-art-orbit-one" />
          <div className="ws-art-orbit ws-art-orbit-two" />
          <div className="ws-art-core">
            <QudioMark />
          </div>
          <div className="ws-art-tile ws-art-clients">
            <span>
              <UsersRound size={20} />
            </span>
            <div>
              <strong>Clients</strong>
              <small>Better connected</small>
            </div>
            <Check size={14} />
          </div>
          <div className="ws-art-tile ws-art-work">
            <span>
              <ListChecks size={20} />
            </span>
            <div>
              <strong>Your work</strong>
              <small>A little more clarity</small>
            </div>
          </div>
          <div className="ws-art-tile ws-art-billing">
            <span>
              <ReceiptIndianRupee size={19} />
            </span>
            <div>
              <strong>Collections</strong>
              <small>All in one place</small>
            </div>
          </div>
          <span className="ws-art-spark ws-art-spark-one" />
          <span className="ws-art-spark ws-art-spark-two" />
        </div>
      </section>
      <div className="ws-stat-grid">
        {stats.map((item) => (
          <Link key={item.title} href={item.href} className="ws-stat-card">
            <div>
              <span className="ws-stat-label">{item.title}</span>
              <span className={`ws-stat-icon ws-tone-${item.tone}`}>
                <item.icon size={19} />
              </span>
            </div>
            <strong>{item.value}</strong>
            <span className="ws-stat-detail">{item.detail}</span>
          </Link>
        ))}
      </div>
      <div className="ws-dashboard-columns">
        <section className="ws-panel ws-work-panel">
          <div className="ws-panel-heading">
            <div>
              <h2>Work at a glance</h2>
              <p>A clear view of what needs your attention.</p>
            </div>
            <span className="ws-badge">Coming soon</span>
          </div>
          <div className="ws-work-empty">
            <div className="ws-empty-stack">
              <span />
              <span />
              <FolderClosed size={29} strokeWidth={1.4} />
            </div>
            <h3>A little less busywork.</h3>
            <p>
              Work items, document requests and upcoming deadlines will have a
              home here as these modules become available.
            </p>
            <Link className="ws-button ws-button-subtle" href={`${base}/work`}>
              Explore work management
            </Link>
          </div>
        </section>
        <section className="ws-panel ws-activity-panel">
          <div className="ws-panel-heading">
            <div>
              <h2>Recent activity</h2>
              <p>The latest from your workspace.</p>
            </div>
            <Clock3 size={18} />
          </div>
          <ol className="ws-activity-list">
            {activity.map((item, index) => (
              <li key={item.id}>
                <span
                  className={`ws-activity-marker ${index === 0 ? "is-latest" : ""}`}
                >
                  <Check size={14} />
                </span>
                <div>
                  <strong>
                    {item.action === "firm.created"
                      ? "Your firm is ready"
                      : "Firm details updated"}
                  </strong>
                  <p>
                    {item.action === "firm.created"
                      ? "Your practice now has a place of its own."
                      : "Your workspace information was saved."}
                  </p>
                  <time dateTime={item.createdAt.toISOString()}>
                    {eventDate.format(item.createdAt)}
                  </time>
                </div>
              </li>
            ))}
          </ol>
          {!activity.length && (
            <p className="ws-simple-empty">
              Workspace updates will appear here.
            </p>
          )}
          <div className="ws-activity-footer">
            <ShieldCheck size={15} />
            Visible only inside your firm.
          </div>
        </section>
      </div>
      <section className="ws-toolkit">
        <div className="ws-section-heading">
          <div>
            <h2>A connected practice</h2>
            <p>The right place for every part of your day.</p>
          </div>
          <span>Built around how CAs work</span>
        </div>
        <div className="ws-toolkit-grid">
          {[
            {
              title: "Your clients",
              text: "Businesses, contacts and every service you provide.",
              slug: "clients",
              icon: UsersRound,
              tone: "green",
              label: `${clientSummary.active} active ${clientSummary.active === 1 ? "client" : "clients"}`,
            },
            {
              title: "Your people",
              text: "A shared workspace, with access that stays in your control.",
              slug: "team",
              icon: ContactRound,
              tone: "blue",
              label: `${memberCount} ${memberCount === 1 ? "member" : "members"}`,
            },
            {
              title: "Your collections",
              text: "Professional fees, invoices and payments in one place.",
              slug: "billing",
              icon: ReceiptIndianRupee,
              tone: "amber",
              label: "Coming soon",
            },
          ].map((item) => (
            <Link
              href={`${base}/${item.slug}`}
              className="ws-toolkit-card"
              key={item.slug}
            >
              <span className={`ws-toolkit-icon ws-tone-${item.tone}`}>
                <item.icon size={23} strokeWidth={1.5} />
              </span>
              <span className="ws-toolkit-meta">{item.label}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              <span className="ws-toolkit-link">
                Open {item.slug === "team" ? "team" : item.slug}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
