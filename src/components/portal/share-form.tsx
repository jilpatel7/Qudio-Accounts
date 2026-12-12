"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { portalStatuses, type PortalKind } from "@/lib/portal";
import { mutate } from "@/components/operations/form-dialog";
type PublicationFields = {
  title: string;
  summary: string | null;
  publicDate: string | null;
  publicStatus: string;
  version: number;
  shared: boolean;
};
export function ShareForm({
  firmId,
  clientId,
  kind,
  resourceId,
  defaultTitle,
  record,
  clientSubmission = false,
}: {
  firmId: string;
  clientId: string;
  kind: PortalKind;
  resourceId: string;
  defaultTitle: string;
  record: PublicationFields | null;
  clientSubmission?: boolean;
}) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget),
      action =
        (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ??
        "publish";
    setBusy(true);
    setError("");
    try {
      await mutate(`/api/firm/${firmId}/portal`, {
        ...Object.fromEntries(form),
        action,
        kind,
        resourceId,
        clientId,
        version: record?.version ?? 0,
      });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save sharing.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      method="post"
      onSubmit={submit}
      className="op-form-grid"
      key={`${resourceId}:${record?.version ?? 0}`}
    >
      <label className="op-field op-wide">
        Client-facing title
        <input
          name="title"
          defaultValue={record?.title ?? defaultTitle}
          required
          maxLength={200}
        />
      </label>
      <label className="op-field op-wide">
        Client-facing description / feedback
        <textarea
          name="summary"
          defaultValue={record?.summary ?? ""}
          maxLength={4000}
          rows={3}
        />
      </label>
      {kind === "work" && (
        <label className="op-field">
          Public status
          <select
            name="publicStatus"
            defaultValue={record?.publicStatus ?? "in_progress"}
          >
            {Object.entries(portalStatuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="op-field">
        Client-facing date (optional)
        <input
          type="date"
          name="publicDate"
          defaultValue={record?.publicDate ?? ""}
        />
      </label>
      <p className="op-hint op-wide">
        Preview: clients see the title, description and date entered above.
        Shared work also shows its published status. Invoices include issued
        financial details; shared file versions are downloadable. Internal notes
        are excluded.
      </p>
      {error && (
        <p className="op-error op-wide" role="alert">
          {error}
        </p>
      )}
      <div className="op-action-row op-wide">
        <button
          type="submit"
          value="publish"
          disabled={busy}
          className="ws-button ws-button-primary"
        >
          {busy
            ? "Saving…"
            : clientSubmission
              ? record?.shared
                ? "Update published feedback"
                : "Publish client feedback"
              : record?.shared
                ? "Update published content"
                : "Publish to client"}
        </button>
        {record?.shared && (
          <button
            type="submit"
            value="withdraw"
            disabled={busy}
            className="ws-button ws-button-secondary"
          >
            {clientSubmission ? "Withdraw feedback" : "Withdraw sharing"}
          </button>
        )}
      </div>
    </form>
  );
}
