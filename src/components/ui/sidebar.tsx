"use client";

// shadcn/ui Sidebar composition, adapted to Qudio's existing CSS and mobile drawer.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
} from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "./controls";

const storageKey = "qudio.sidebar.open";
const SidebarContext = createContext<{
  open: boolean;
  toggleSidebar: () => void;
} | null>(null);

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar requires SidebarProvider.");
  return context;
}

export function SidebarProvider({ children, ...props }: ComponentProps<"div">) {
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);
  const toggleSidebar = useCallback(() => setOpen((value) => !value), []);

  useEffect(() => {
    try {
      setOpen(localStorage.getItem(storageKey) !== "false");
    } catch {
      // Sidebar controls remain available when browser storage is disabled.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, String(open));
    } catch {
      // Persistence is optional.
    }
  }, [open, ready]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "b" &&
        window.matchMedia("(min-width: 901px)").matches &&
        !(event.target instanceof HTMLElement &&
          event.target.closest("input, textarea, select, [contenteditable]"))
      ) {
        event.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  return (
    <SidebarContext.Provider value={{ open, toggleSidebar }}>
      <div
        {...props}
        data-slot="sidebar-provider"
        data-state={open ? "expanded" : "collapsed"}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export function Sidebar(props: ComponentProps<"aside">) {
  const { open } = useSidebar();
  return (
    <aside
      {...props}
      data-slot="sidebar"
      data-state={open ? "expanded" : "collapsed"}
      data-collapsible={open ? "" : "icon"}
    />
  );
}

export function SidebarInset(props: ComponentProps<"div">) {
  return <div {...props} data-slot="sidebar-inset" />;
}

export function SidebarTrigger() {
  const { open, toggleSidebar } = useSidebar();
  const label = open ? "Minimize sidebar" : "Maximize sidebar";
  return (
    <Button
      type="button"
      variant="secondary"
      className="ws-sidebar-toggle"
      data-slot="sidebar-trigger"
      aria-label={label}
      aria-expanded={open}
      aria-controls="workspace-sidebar"
      title={`${label} (Ctrl+B)`}
      onClick={toggleSidebar}
    >
      {open ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
    </Button>
  );
}
