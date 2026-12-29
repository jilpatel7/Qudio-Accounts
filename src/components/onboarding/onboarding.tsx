"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import type { Driver, DriveStep } from "driver.js";
import {
  ArrowRight,
  Check,
  CircleHelp,
  Compass,
  ListChecks,
  RotateCcw,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/controls";
import { workspaceModules } from "@/components/workspace/modules";
import { type OnboardingAction, type OnboardingData } from "@/lib/onboarding";
import "driver.js/dist/driver.css";
import "./onboarding.css";

type Context = {
  data: OnboardingData | null;
  base: string;
  overview: boolean;
  saving: boolean;
  error: string;
  openHelp: () => void;
  save: (action: OnboardingAction, section?: string) => Promise<boolean>;
};
const OnboardingContext = createContext<Context | null>(null);
const panelDescriptions: Record<string, string> = {
  "": "Start your day with client counts, upcoming work and recent activity. Open a summary to jump to the records behind it.",
  clients:
    "Find client profiles, contacts and services. Open a client to see its linked work, documents and access details.",
  engagements:
    "An engagement defines a service for a client. Open one to see its period, cadence and connected work items.",
  work: "Filter tasks by client, status, priority or target date. Open a task to see its owner, preparation, review and completion actions.",
  documents:
    "Use Requests to collect documents and Files to find submissions. Open a record to check file versions, replacements and review status.",
  compliance:
    "Switch between month and list views to see deadlines. Open an item to review its internal target, filing status and acknowledgement.",
  billing:
    "Create professional-fee invoices and track collections. Open an invoice to review line items, issue it or record a payment.",
  team: "Review the memberships available to your role. Owners and admins can invite staff and manage their roles and access.",
  automations:
    "Manage recurring work and reminders. Open a rule to review its schedule and the work it creates.",
  reports:
    "Review workload and deadlines, filter by date or client, and export a report. Managers can also review collections and ageing.",
  notifications:
    "Read reminders and updates available to you. Follow a notification to its linked record and mark it as read.",
  settings:
    "Review firm details and preferences. Owners and admins can update branding and billing settings; the 2FA card shows your own account status.",
};
const workspaceGuide = workspaceModules.map((panel) => ({
  ...panel,
  description: panelDescriptions[panel.slug] ?? panel.description,
}));
const portalGuide = [
  {
    slug: "",
    label: "Overview",
    description:
      "Your business at a glance, with shared work, open requests and updates.",
  },
  {
    slug: "requests",
    label: "Requests",
    description:
      "See what your firm needs. Open a request to upload files and follow their review.",
  },
  {
    slug: "work",
    label: "Work",
    description:
      "Follow the status and dates of work your firm has shared with you.",
  },
  {
    slug: "documents",
    label: "Documents",
    description: "Access documents explicitly shared by your firm.",
  },
  {
    slug: "billing",
    label: "Invoices",
    description:
      "View issued invoices, balances and payments recorded by your firm.",
  },
  {
    slug: "notifications",
    label: "Updates",
    description: "Read updates about the records shared with your business.",
  },
];

function visibleElement(selector: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden",
  );
}

export function OnboardingProvider({
  firmId,
  clientId,
  children,
}: {
  firmId: string;
  clientId?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const base = clientId ? `/portal/${firmId}/${clientId}` : `/firm/${firmId}`;
  const endpoint = `/api/onboarding?${new URLSearchParams({ firmId, ...(clientId ? { clientId } : {}) })}`;
  const [data, setData] = useState<OnboardingData | null>(null);
  const [dialog, setDialog] = useState<"welcome" | "help" | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingTour, setLoadingTour] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const prompted = useRef(false);
  const tour = useRef<Driver | null>(null);
  const scope = useRef(endpoint);
  const pendingAction = useRef<{
    action: OnboardingAction;
    section?: string;
  } | null>(null);
  const mounted = useRef(true);
  const generation = useRef(0);

  const save = useCallback(
    async (action: OnboardingAction, section?: string) => {
      setSaving(true);
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...(section ? { section } : {}) }),
        });
        if (!response.ok) throw new Error("Save failed");
        if (!mounted.current || scope.current !== endpoint) return true;
        if (
          !pendingAction.current ||
          (pendingAction.current.action === action &&
            pendingAction.current.section === section)
        ) {
          pendingAction.current = null;
          setError("");
        }
        setData(
          (current) =>
            current && {
              ...current,
              ...(action === "complete-tour"
                ? { tourState: "completed" as const }
                : {}),
              ...(action === "skip-tour" && current.tourState !== "completed"
                ? { tourState: "skipped" as const }
                : {}),
              ...(action === "dismiss-checklist"
                ? { checklistHidden: true }
                : {}),
              ...(action === "show-checklist"
                ? { checklistHidden: false }
                : {}),
              ...(action === "visit"
                ? {
                    tasks: current.tasks.map((task) =>
                      task.id === section ? { ...task, complete: true } : task,
                    ),
                  }
                : {}),
            },
        );
        return true;
      } catch {
        if (mounted.current && scope.current === endpoint) {
          pendingAction.current = { action, section };
          setError("We couldn't save your progress. Please try again.");
        }
        return false;
      } finally {
        if (mounted.current && scope.current === endpoint) setSaving(false);
      }
    },
    [endpoint],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current++;
      tour.current?.destroy();
    };
  }, []);

  useEffect(() => {
    scope.current = endpoint;
    prompted.current = false;
    pendingAction.current = null;
    setData(null);
    setDialog(null);
    setError("");
  }, [endpoint]);

  useEffect(() => {
    setDialog(null);
  }, [pathname]);

  useEffect(() => {
    const controller = new AbortController();
    generation.current++;
    tour.current?.destroy();
    tour.current = null;
    async function load() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Load failed");
        const result: OnboardingData = await response.json();
        if (controller.signal.aborted) return;
        setData(result);
        if (!pendingAction.current) setError("");
        if (result.tourState === "unseen" && !prompted.current) {
          prompted.current = true;
          setDialog("welcome");
        }
        const section = pathname.slice(base.length).split("/")[1];
        if (
          result.experience !== "firm" &&
          result.tasks.some((task) => task.id === section && !task.complete)
        )
          void save("visit", section);
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Getting-started help is unavailable. You can keep working and retry here.",
          );
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, base, pathname, save, reload]);

  useEffect(() => {
    const stop = () => {
      generation.current++;
      tour.current?.destroy();
      tour.current = null;
    };
    window.addEventListener("resize", stop);
    return () => window.removeEventListener("resize", stop);
  }, []);

  async function startTour() {
    if (loadingTour || saving || !data) return;
    setLoadingTour(true);
    const run = ++generation.current;
    try {
      const { driver } = await import("driver.js");
      if (
        !(await save("skip-tour")) ||
        !mounted.current ||
        run !== generation.current
      )
        return;
      setDialog(null);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      if (!mounted.current || run !== generation.current) return;
      const portal = data.experience === "portal";
      const sidebar = visibleElement(".ws-shell")?.querySelector<HTMLElement>(".ws-sidebar");
      if (!portal) sidebar?.setAttribute("data-tour-open", "true");
      const panels = portal
        ? portalGuide
        : workspaceGuide.filter(
            (item) =>
              data.experience === "firm" ||
              !["billing", "automations"].includes(item.slug),
          );
      const candidates = [
        portal
          ? [
              "[data-tour='business']",
              "Your business",
              "This is the business you are viewing. Use Switch business to move between businesses you can access.",
            ]
          : [
              ".ws-sidebar [data-tour='workspace-switcher']",
              "Choose the right workspace",
              "This selector shows your current firm. Use it to switch between firms you can access.",
            ],
        ...panels.map((panel) => [
          portal
            ? `[data-tour='portal-panel-${panel.slug || "overview"}']`
            : `.ws-sidebar [data-tour='panel-${panel.slug || "dashboard"}']`,
          panel.label,
          panel.description,
        ]),
        ...(!portal
          ? [
              [
                ".ws-search-trigger",
                "Find records quickly",
                "Search the records available to you across the workspace. You can also press Ctrl+K or Command+K.",
              ],
              [
                ".ws-profile-trigger",
                "Your profile",
                "Open your profile to find firm settings or sign out safely. Your current role is shown below your name.",
              ],
            ]
          : []),
        [
          "[data-tour='help']",
          "Return here for help",
          "Replay this panel-by-panel tour, learn about the current page, or track your getting-started checklist here any time.",
        ],
      ];
      const steps: DriveStep[] = candidates.flatMap(
        ([selector, title, description]) => {
          const element = visibleElement(selector);
          return element ? [{ element, popover: { title, description } }] : [];
        },
      );
      if (!steps.length) throw new Error("No tour targets");
      tour.current?.destroy();
      tour.current = driver({
        steps,
        showProgress: true,
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        duration: 180,
        smoothScroll: false,
        stagePadding: 7,
        stageRadius: 10,
        overlayColor: "#183b2b",
        overlayOpacity: 0.5,
        disableActiveInteraction: true,
        popoverClass: "qudio-tour",
        nextBtnText: "Next",
        prevBtnText: "Back",
        doneBtnText: "Finish tour",
        closeBtnLabel: "Skip tour",
        progressText: "{{current}} of {{total}}",
        onHighlightStarted: (element) => {
          if (element?.closest(".ws-sidebar"))
            sidebar?.setAttribute("data-tour-open", "true");
          else sidebar?.removeAttribute("data-tour-open");
        },
        onDestroyed: (_element, _step, options) => {
          sidebar?.removeAttribute("data-tour-open");
          if (!mounted.current) return;
          if (options.reason === "done") void save("complete-tour");
          if (["close", "escape", "overlay"].includes(options.reason ?? ""))
            void save("skip-tour");
          visibleElement("[data-tour='help']")?.focus({ preventScroll: true });
        },
      });
      tour.current.drive();
    } catch {
      document
        .querySelector(".ws-sidebar[data-tour-open]")
        ?.removeAttribute("data-tour-open");
      if (mounted.current) {
        setError("We couldn't start the tour. Please try again.");
        setDialog("help");
      }
    } finally {
      if (mounted.current) setLoadingTour(false);
    }
  }

  const isPortal = data?.experience === "portal" || !!clientId;
  const guide = isPortal
    ? portalGuide
    : workspaceGuide.filter(
        (item) =>
          data?.experience === "firm" ||
          !["billing", "automations"].includes(item.slug),
      );
  const section = pathname.slice(base.length).split("/")[1] ?? "";
  const page = guide.find((item) => item.slug === section) ?? guide[0];
  const closeWelcome = async () => {
    if (await save("skip-tour")) setDialog(null);
  };
  const context: Context = {
    data,
    base,
    overview: pathname === base,
    saving,
    error,
    openHelp: () => setDialog("help"),
    save,
  };
  return (
    <OnboardingContext.Provider value={context}>
      {children}
      <Dialog
        open={dialog === "welcome"}
        onOpenChange={(open) => {
          if (!open && !saving && !loadingTour) void closeWelcome();
        }}
      >
        <DialogContent
          className="ob-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!loadingTour)
              visibleElement("[data-tour='help']")?.focus({
                preventScroll: true,
              });
          }}
        >
          <span className="ob-symbol">
            <Compass size={25} />
          </span>
          <DialogTitle>
            Welcome to {isPortal ? "your client space" : "your workspace"}.
          </DialogTitle>
          <DialogDescription>
            {isPortal
              ? "Find shared work, send requested documents and review invoices in one place."
              : data?.experience === "employee"
                ? "Find your clients, follow assigned work and keep documents moving."
                : "Bring your clients, services and daily work together. Let's show you where things live."}{" "}
            Take a panel-by-panel tour, or explore at your own pace.
          </DialogDescription>
          {error && (
            <p className="ob-error" role="alert">
              {error}
            </p>
          )}
          <div className="ob-dialog-actions">
            <Button
              type="button"
              variant="secondary"
              disabled={saving || loadingTour}
              onClick={() => void closeWelcome()}
            >
              Skip for now
            </Button>
            <Button
              type="button"
              disabled={saving || loadingTour}
              onClick={() => void startTour()}
            >
              <Compass size={16} />
              {loadingTour ? "Preparing tour…" : "Take a quick tour"}
            </Button>
          </div>
          <p className="ob-fine-print">
            You can replay the tour from Help whenever you need it.
          </p>
        </DialogContent>
      </Dialog>
      <Dialog
        open={dialog === "help"}
        onOpenChange={(open) => {
          if (!open && !loadingTour) setDialog(null);
        }}
      >
        <DialogContent
          className="ob-dialog ob-help-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!loadingTour)
              visibleElement("[data-tour='help']")?.focus({
                preventScroll: true,
              });
          }}
        >
          <DialogTitle>Your Qudio guide</DialogTitle>
          <DialogDescription>
            A little guidance, whenever you need it.
          </DialogDescription>
          <section className="ob-page-help">
            <span>ABOUT THIS PANEL</span>
            <h3>{page.label}</h3>
            <p>{page.description}</p>
          </section>
          {error && (
            <p className="ob-error" role="alert">
              {error}{" "}
              <button
                type="button"
                onClick={() =>
                  pendingAction.current
                    ? void save(
                        pendingAction.current.action,
                        pendingAction.current.section,
                      )
                    : setReload((value) => value + 1)
                }
              >
                Try again
              </button>
            </p>
          )}
          <div className="ob-help-actions">
            <Button
              type="button"
              variant="secondary"
              disabled={!data || saving || loadingTour}
              onClick={() => void startTour()}
            >
              <RotateCcw size={15} />
              {loadingTour ? "Preparing tour…" : "Replay workspace tour"}
            </Button>
            {data?.checklistHidden && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => void save("show-checklist")}
              >
                <ListChecks size={15} />
                Show checklist
              </Button>
            )}
          </div>
          {data && <ChecklistContent />}
          <section className="ob-guide">
            <h3>Explore your panels</h3>
            {guide.map((item) => (
              <Link
                key={item.slug}
                href={`${base}${item.slug ? `/${item.slug}` : ""}`}
                onClick={() => setDialog(null)}
              >
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </section>
        </DialogContent>
      </Dialog>
    </OnboardingContext.Provider>
  );
}

export function OnboardingHelp() {
  const context = useContext(OnboardingContext);
  if (!context) return null;
  return (
    <button
      type="button"
      data-tour="help"
      data-onboarding-state={context.data?.tourState ?? "loading"}
      className={`ob-help-button${context.error ? " ob-help-error" : ""}`}
      onClick={context.openHelp}
      aria-label="Help and getting started"
      title={context.error || "Help and getting started"}
    >
      <CircleHelp size={19} />
      <span>Help</span>
      {context.error && <span className="ob-error-dot" aria-hidden="true" />}
    </button>
  );
}

function ChecklistContent({ actions }: { actions?: ReactNode }) {
  const context = useContext(OnboardingContext);
  if (!context?.data) return null;
  const { tasks } = context.data;
  const complete = tasks.filter((task) => task.complete).length;
  return (
    <div className="ob-checklist-content">
      <div className="ob-checklist-heading">
        <div>
          <h3>Getting started</h3>
          <p>
            {complete === tasks.length
              ? "You're all set. Keep exploring at your own pace."
              : `${complete} of ${tasks.length} ${context.data.experience === "firm" ? "steps completed" : "panels explored"}`}
          </p>
        </div>
        {actions}
      </div>
      <div
        className="ob-progress"
        role="progressbar"
        aria-label="Getting started progress"
        aria-valuemin={0}
        aria-valuemax={tasks.length}
        aria-valuenow={complete}
      >
        <span style={{ width: `${(complete / tasks.length) * 100}%` }} />
      </div>
      <ul>
        {tasks.map((task) => (
          <li key={task.id}>
            <Link
              href={task.href}
              className={task.complete ? "ob-task-complete" : ""}
            >
              <span
                className="ob-task-check"
                aria-label={task.complete ? "Completed" : "Not completed"}
              >
                {task.complete ? <Check size={13} /> : null}
              </span>
              <span>
                <strong>{task.title}</strong>
                <small>{task.description}</small>
              </span>
              <ArrowRight size={15} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OnboardingChecklist() {
  const context = useContext(OnboardingContext);
  if (!context?.data || !context.overview || context.data.checklistHidden)
    return null;
  return (
    <section className="ob-checklist" aria-label="Getting started">
      <ChecklistContent actions={<div className="ob-checklist-tools">
        <button type="button" onClick={context.openHelp}>
          <CircleHelp size={14} />
          Open guide
        </button>
        <button
          type="button"
          aria-label="Dismiss getting-started checklist"
          title="Hide checklist; restore it from Help"
          disabled={context.saving}
          onClick={() => void context.save("dismiss-checklist")}
        >
          <X size={17} />
        </button>
      </div>} />
      {context.error && (
        <p className="ob-error" role="alert">
          {context.error}
        </p>
      )}
    </section>
  );
}
