export const portalStatuses = {
  in_progress: "In progress",
  waiting_for_you: "Waiting for you",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;
export type PortalKind = "work" | "request" | "version" | "invoice";
export const portalKinds: PortalKind[] = [
  "work",
  "request",
  "version",
  "invoice",
];
export function portalBase(firmId: string, clientId: string) {
  return `/portal/${encodeURIComponent(firmId)}/${encodeURIComponent(clientId)}`;
}
