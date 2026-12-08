export const workspaceModules = [
  {
    slug: "",
    label: "Dashboard",
    icon: "LayoutDashboard",
    group: "Workspace",
    available: true,
    description: "Your practice at a glance.",
  },
  {
    slug: "clients",
    label: "Clients",
    icon: "UsersRound",
    group: "Workspace",
    available: true,
    description: "One place for your client businesses, contacts and services.",
    features: [
      "Client profiles and contacts",
      "Services and client-specific work",
      "Portal invitations and access",
    ],
  },
  {
    slug: "engagements",
    label: "Engagements",
    icon: "BriefcaseBusiness",
    group: "Workspace",
    available: true,
    description: "Keep every client service connected to the work it creates.",
    features: [
      "Services by client",
      "Recurring and one-off engagements",
      "Connected work and deliverables",
    ],
  },
  {
    slug: "work",
    label: "Work & Tasks",
    icon: "ListChecks",
    group: "Workspace",
    available: true,
    description:
      "A clear view of what needs doing, who owns it and when it is due.",
    features: [
      "Assignments and due dates",
      "Preparation and internal review",
      "Completion and shared deliverables",
    ],
  },
  {
    slug: "documents",
    label: "Documents",
    icon: "FolderClosed",
    group: "Workspace",
    available: true,
    description:
      "Bring document requests, submissions and review into one place.",
    features: [
      "Requests and pending documents",
      "File versions and replacements",
      "Private files and shared deliverables",
    ],
  },
  {
    slug: "compliance",
    label: "Compliance Calendar",
    icon: "CalendarDays",
    group: "Practice",
    available: true,
    description: "Keep statutory deadlines and your internal targets in view.",
    features: [
      "Client-specific deadlines",
      "Internal target dates",
      "Filing and acknowledgement tracking",
    ],
  },
  {
    slug: "billing",
    label: "Billing & Collections",
    icon: "ReceiptIndianRupee",
    group: "Practice",
    available: true,
    description: "A clear home for your professional fees and collections.",
    features: [
      "Client invoices",
      "Outstanding professional fees",
      "Payment tracking",
    ],
  },
  {
    slug: "team",
    label: "Team",
    icon: "ContactRound",
    group: "Practice",
    available: true,
    description: "The people who share your practice.",
  },
  {
    slug: "automations",
    label: "Automations",
    icon: "ListChecks",
    group: "Manage",
    available: true,
    description: "Recurring work and reminder delivery.",
  },
  {
    slug: "reports",
    label: "Reports",
    icon: "LayoutDashboard",
    group: "Manage",
    available: true,
    description: "Workload, deadlines and collections.",
  },
  {
    slug: "notifications",
    label: "Notifications",
    icon: "CalendarDays",
    group: "Manage",
    available: true,
    description: "Your authorized reminders and updates.",
  },
  {
    slug: "settings",
    label: "Settings",
    icon: "Settings2",
    group: "Manage",
    available: true,
    description: "Your firm details and preferences.",
  },
] as const;

export function displayRole(role: string) {
  return role === "owner" ? "Owner" : role === "admin" ? "Admin" : "Employee";
}
export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "Q"
  );
}
