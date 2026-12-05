import {
  LayoutDashboard,
  UsersRound,
  BriefcaseBusiness,
  ListChecks,
  FolderClosed,
  CalendarDays,
  ReceiptIndianRupee,
  ContactRound,
  Settings2,
} from "lucide-react";
import { workspaceModules } from "./modules";
const icons = {
  LayoutDashboard,
  UsersRound,
  BriefcaseBusiness,
  ListChecks,
  FolderClosed,
  CalendarDays,
  ReceiptIndianRupee,
  ContactRound,
  Settings2,
};
export function WorkspaceIcon({
  name,
  size = 19,
}: {
  name: (typeof workspaceModules)[number]["icon"];
  size?: number;
}) {
  const Icon = icons[name];
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true" />;
}
