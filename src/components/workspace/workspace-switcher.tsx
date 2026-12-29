"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { displayRole, initials } from "./modules";
export type WorkspaceChoice = {
  id: string;
  name: string;
  practiceType: string;
  role: string;
};
type CurrentWorkspace = WorkspaceChoice & {
  hasLogo?: boolean;
  logoVersion?: number;
};
export function WorkspaceSwitcher({
  firm,
  workspaces,
  onSwitch,
}: {
  firm: CurrentWorkspace;
  workspaces: WorkspaceChoice[];
  onSwitch: () => void;
}) {
  const router = useRouter(),
    trigger = useRef<HTMLButtonElement>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const choices = workspaces.some((workspace) => workspace.id === firm.id)
    ? workspaces
    : [firm, ...workspaces];
  return (
    <Select
      value={firm.id}
      disabled={pending}
      onOpenChange={(open) => {
        // Keep the popup in the native mobile drawer's top layer and focus boundary.
        if (open)
          setPortalContainer(
            trigger.current?.closest<HTMLDialogElement>("dialog[open]") ?? null,
          );
      }}
      onValueChange={(id) => {
        if (id === firm.id || !choices.some((workspace) => workspace.id === id))
          return;
        onSwitch();
        startTransition(() => router.push(`/firm/${id}`));
      }}
    >
      <SelectTrigger
        ref={trigger}
        className="ws-firm-switch ws-workspace-trigger"
        data-tour="workspace-switcher"
        aria-label={`Switch workspace. Current workspace: ${firm.name}`}
        aria-busy={pending}
        title={firm.name}
      >
        <span className="ws-firm-avatar" aria-hidden="true">
          {firm.hasLogo ? (
            <img
              src={`/api/firm/${firm.id}/logo?v=${firm.logoVersion ?? 0}`}
              alt=""
              width={36}
              height={36}
              style={{ objectFit: "contain", borderRadius: 7 }}
            />
          ) : (
            initials(firm.name)
          )}
        </span>
        <span className="ws-workspace-current">
          <SelectValue>
            <strong>{firm.name}</strong>
            <small>
              {pending
                ? "Opening workspace..."
                : firm.practiceType === "solo"
                  ? "Solo practice"
                  : "Team practice"}
            </small>
          </SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent
        portalContainer={portalContainer}
        className="ws-workspace-menu"
        align="start"
      >
        <SelectGroup>
          <SelectLabel>Your workspaces</SelectLabel>
          {choices.map((workspace) => (
            <SelectItem
              key={workspace.id}
              value={workspace.id}
              textValue={workspace.name}
              disabled={workspace.id === firm.id}
              className="ws-workspace-option"
            >
              <span>
                <strong>{workspace.name}</strong>
                <small>
                  {workspace.id === firm.id
                    ? "Current workspace"
                    : displayRole(workspace.role)}
                </small>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
        {choices.length === 1 && (
          <p className="ws-workspace-note">You have access to one workspace.</p>
        )}
      </SelectContent>
    </Select>
  );
}
