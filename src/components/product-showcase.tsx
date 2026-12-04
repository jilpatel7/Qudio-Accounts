"use client";

import { useState, useRef, type KeyboardEvent } from "react";
import {
  LayoutDashboard,
  Users,
  FolderOpen,
  IndianRupee,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Check,
  CalendarDays,
  CircleCheck,
  Circle,
} from "lucide-react";
import { QudioMark } from "./brand";

const views = [
  {
    id: "work",
    label: "Work & deadlines",
    icon: LayoutDashboard,
    title: "A little clarity for your day.",
    subtitle: "See what is pending, who owns it, and what comes next.",
    metricLabels: ["Active work", "Awaiting documents", "Ready for review"],
    metrics: ["24", "08", "05"],
    columns: ["Client / engagement", "Owner", "Target", "Status"],
    rows: [
      [
        "Aster Trading",
        "Monthly GST preparation",
        "AP",
        "12 Dec",
        "Awaiting documents",
      ],
      ["Mehta & Sons", "Accounts review", "NS", "14 Dec", "Ready for review"],
      ["Kavya Shah", "Income tax engagement", "AP", "16 Dec", "In progress"],
      ["Northstar Studio", "Annual accounts", "RK", "18 Dec", "In progress"],
    ],
    sideTitle: "The next right step",
    sideText: "Keep the work moving without losing the details.",
    items: [
      "Review Mehta & Sons documents",
      "Follow up with Aster Trading",
      "Share Northstar’s work summary",
    ],
    note: "Internal target dates shown. Statutory due dates are managed separately.",
  },
  {
    id: "clients",
    label: "Client management",
    icon: Users,
    title: "Every client. One connected view.",
    subtitle: "A client record that connects people, services, and work.",
    metricLabels: ["Active clients", "Engagements", "Client contacts"],
    metrics: ["36", "72", "48"],
    columns: ["Client / service", "Owner", "Next target", "Status"],
    rows: [
      ["Aster Trading", "GST & accounts", "AP", "12 Dec", "Awaiting documents"],
      [
        "Mehta & Sons",
        "Accounts & advisory",
        "NS",
        "14 Dec",
        "Ready for review",
      ],
      ["Kavya Shah", "Income tax", "AP", "16 Dec", "In progress"],
      ["Northstar Studio", "Annual accounts", "RK", "18 Dec", "In progress"],
    ],
    sideTitle: "Aster Trading",
    sideText: "Contacts, engagements, and documents connected to one business.",
    items: [
      "Primary contact: Aarav Mehta",
      "Two active engagements",
      "Three documents requested",
    ],
    note: "One client can have multiple engagements without duplicate records.",
  },
  {
    id: "documents",
    label: "Document collection",
    icon: FolderOpen,
    title: "Less chasing. Better context.",
    subtitle: "Give every request, upload, and review a clear home.",
    metricLabels: ["Open requests", "Files received", "Needs replacement"],
    metrics: ["12", "28", "03"],
    columns: ["Client / document request", "Owner", "Target", "Status"],
    rows: [
      [
        "Aster Trading",
        "Sales & purchase records",
        "AP",
        "12 Dec",
        "Awaiting documents",
      ],
      ["Mehta & Sons", "Bank statements", "NS", "14 Dec", "Ready for review"],
      ["Kavya Shah", "Supporting documents", "AP", "16 Dec", "In progress"],
      ["Northstar Studio", "Expense records", "RK", "18 Dec", "In progress"],
    ],
    sideTitle: "A clearer handoff",
    sideText: "Request progress and individual file review stay separate.",
    items: [
      "Ask for the documents you need",
      "Let clients upload from a browser",
      "Review files or request replacements",
    ],
    note: "Receiving a file does not automatically complete the whole request.",
  },
  {
    id: "billing",
    label: "Client billing",
    icon: IndianRupee,
    title: "Keep your professional fees in view.",
    subtitle: "Connect invoices, recorded payments, and client balances.",
    metricLabels: ["Invoiced", "Payments recorded", "Outstanding"],
    metrics: ["₹86,000", "₹37,500", "₹48,500"],
    columns: ["Client / invoice", "Owner", "Invoice amount", "Status"],
    rows: [
      [
        "Aster Trading",
        "INV-026 · Professional fees",
        "AP",
        "₹12,500",
        "Payment pending",
      ],
      [
        "Mehta & Sons",
        "INV-025 · Professional fees",
        "NS",
        "₹18,000",
        "Payment recorded",
      ],
      [
        "Kavya Shah",
        "INV-024 · Professional fees",
        "AP",
        "₹8,000",
        "Payment pending",
      ],
      [
        "Northstar Studio",
        "INV-023 · Professional fees",
        "RK",
        "₹28,000",
        "Payment pending",
      ],
    ],
    sideTitle: "Aster Trading · INV-026",
    sideText: "A simple view of the invoice and its recorded payments.",
    items: [
      "Invoice amount: ₹12,500",
      "Payment recorded: ₹7,500",
      "Balance remaining: ₹5,000",
    ],
    note: "Illustrative fee records. No real invoice or payment is created.",
  },
];

function statusClass(status: string) {
  if (status === "Ready for review" || status === "Payment recorded")
    return "status-green";
  if (status === "In progress") return "status-blue";
  return "status-amber";
}

export function ProductShowcase() {
  const [selected, setSelected] = useState(0);
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const view = views[selected];

  function handleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % views.length;
    else if (event.key === "ArrowLeft")
      next = (index + views.length - 1) % views.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = views.length - 1;
    else return;
    event.preventDefault();
    setSelected(next);
    tabButtons.current[next]?.focus();
  }

  return (
    <>
      <div
        className="product-tabs"
        role="tablist"
        aria-label="Explore product areas"
      >
        {views.map(({ id, label, icon: Icon }, i) => (
          <button
            key={id}
            ref={(el) => {
              tabButtons.current[i] = el;
            }}
            id={`tab-${id}`}
            type="button"
            role="tab"
            tabIndex={selected === i ? 0 : -1}
            aria-selected={selected === i}
            aria-controls="product-preview-panel"
            onClick={() => setSelected(i)}
            onKeyDown={(event) => handleKey(event, i)}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      <div
        className="showcase-frame"
        id="product-preview-panel"
        role="tabpanel"
        aria-labelledby={`tab-${view.id}`}
        tabIndex={0}
      >
        <div className="app-window">
          <aside
            className="app-sidebar"
            aria-label="Illustrative application navigation"
          >
            <div className="app-logo">
              <QudioMark />
              <span>Qudio</span>
            </div>
            <div className="firm-switch">
              <span className="firm-avatar">AP</span>
              <div>
                <strong>Patel & Associates</strong>
                <small>Firm workspace</small>
              </div>
              <ChevronDown size={14} />
            </div>
            <span className="sidebar-label">WORKSPACE</span>
            {views.map(({ id, label, icon: Icon }) => (
              <div
                key={id}
                className={`app-nav-item${id === view.id ? " is-active" : ""}`}
              >
                <Icon size={17} />
                <span>{label}</span>
              </div>
            ))}
            <div className="sidebar-bottom">
              <span className="avatar avatar-teal">AP</span>
              <div>
                <strong>Ananya Patel</strong>
                <small>Firm owner</small>
              </div>
            </div>
          </aside>
          <div className="app-main">
            <div className="app-topbar">
              <span>
                Workspace <span className="breadcrumb-separator">/</span>{" "}
                <strong>{view.label}</strong>
              </span>
              <span className="sample-label">Product concept</span>
            </div>
            <div className="app-content" key={view.id}>
              <div className="app-welcome">
                <div>
                  <p>YOUR PRACTICE, CONNECTED</p>
                  <h3>{view.title}</h3>
                  <span>{view.subtitle}</span>
                </div>
                <span className="app-date">
                  <CalendarDays size={15} /> December
                </span>
              </div>
              <div className="app-stats">
                {view.metrics.map((metric, i) => (
                  <div key={view.metricLabels[i]}>
                    <span>{view.metricLabels[i]}</span>
                    <strong>{metric}</strong>
                    <div className="metric-line">
                      <i style={{ width: `${[65, 35, 48][i]}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="app-work-grid">
                <div className="work-table-card">
                  <div className="table-toolbar">
                    <h4>{view.label}</h4>
                    <div>
                      <span>
                        <Search size={15} />
                      </span>
                      <span>
                        <SlidersHorizontal size={15} />
                      </span>
                    </div>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          {view.columns.map((col) => (
                            <th key={col}>{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {view.rows.map(
                          ([client, service, owner, date, status], i) => (
                            <tr key={client}>
                              <td>
                                <span className={`client-monogram tone-${i}`}>
                                  {client
                                    .split(" ")
                                    .map((x) => x[0])
                                    .slice(0, 2)
                                    .join("")}
                                </span>
                                <div>
                                  <strong>{client}</strong>
                                  <small>{service}</small>
                                </div>
                              </td>
                              <td>
                                <span className={`avatar tone-${i}`}>
                                  {owner}
                                </span>
                              </td>
                              <td>{date}</td>
                              <td>
                                <span
                                  className={`status ${statusClass(status)}`}
                                >
                                  {status}
                                </span>
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <aside className="next-step-card">
                  <span className="next-step-icon">
                    <CircleCheck size={23} />
                  </span>
                  <h4>{view.sideTitle}</h4>
                  <p>{view.sideText}</p>
                  <ul>
                    {view.items.map((item, i) => (
                      <li key={item}>
                        {i === 0 ? <Check size={15} /> : <Circle size={14} />}
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </aside>
              </div>
              <p className="app-footnote">{view.note}</p>
            </div>
          </div>
        </div>
      </div>
      <p className="concept-note">
        Illustrative product previews with fictional sample data. Live
        application features are being built separately.
      </p>
    </>
  );
}
