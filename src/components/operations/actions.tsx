"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Textarea } from "@/components/ui/controls";
import { FormDialog, mutate, formValues } from "./form-dialog";
import { SelectField } from "./fields";
export function StatusAction({
  endpoint,
  version,
  value,
  label,
}: {
  endpoint: string;
  version: number;
  value: string;
  label: string;
}) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="op-inline-action">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await mutate(endpoint, { version, status: value });
            router.refresh();
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "Could not connect.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving..." : label}
      </Button>
      {error && (
        <p className="op-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function NotesForm({
  firmId,
  workId,
  version,
  notes,
}: {
  firmId: string;
  workId: string;
  version: number;
  notes: string | null;
}) {
  return (
    <FormDialog
      trigger="Edit notes"
      title="Internal work notes"
      description="These notes stay inside the firm workspace."
      onSubmit={async (form) => {
        await mutate(
          `/api/firm/${firmId}/work/${workId}/notes`,
          { ...formValues(form), version },
          "PATCH",
        );
      }}
    >
      <label className="op-field">
        Notes
        <Textarea
          name="internalNotes"
          rows={8}
          maxLength={4000}
          defaultValue={notes ?? ""}
        />
      </label>
    </FormDialog>
  );
}
export function UploadForm({
  firmId,
  workId,
  requestId,
  documentId,
  kind,
}: {
  firmId: string;
  workId: string;
  requestId?: string | null;
  documentId?: string;
  kind: "support" | "deliverable";
}) {
  return (
    <FormDialog
      trigger={
        documentId
          ? "Upload new version"
          : kind === "support"
            ? "Upload file"
            : "Upload deliverable"
      }
      title={
        documentId
          ? "Keep the history. Add a new version."
          : "Add a private file."
      }
      submit="Upload file"
      description="PDF, images, TXT, CSV, DOCX or XLSX. Up to 20 MB per file. Files remain private to authorized staff."
      onSubmit={async (form, requestKey) => {
        form.set("requestKey", requestKey);
        form.set("kind", kind);
        if (requestId) form.set("requestId", requestId);
        if (documentId) form.set("documentId", documentId);
        const result = await mutate(
          `/api/firm/${firmId}/work/${workId}/files`,
          form,
        );
        return `/firm/${firmId}/documents/files/${result.documentId}`;
      }}
    >
      <label className="op-field">
        File
        <Input
          name="file"
          type="file"
          required
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx"
        />
      </label>
      <p className="op-hint">
        Each new version starts pending review. Keep untrusted files isolated
        when opening them.
      </p>
    </FormDialog>
  );
}
export function ReviewForm({
  firmId,
  documentId,
  versionId,
  version,
}: {
  firmId: string;
  documentId: string;
  versionId: string;
  version: number;
}) {
  return (
    <FormDialog
      trigger="Review file"
      title="Review this file version"
      description="Accept the latest version, or explain what needs replacing."
      onSubmit={async (form) => {
        await mutate(
          `/api/firm/${firmId}/documents/files/${documentId}/versions/${versionId}/review`,
          { ...formValues(form), version },
        );
      }}
    >
      <SelectField
        name="reviewStatus"
        label="Decision"
        value="accepted"
        options={{
          accepted: "Accept file",
          replacement_requested: "Request replacement",
        }}
      />
      <label className="op-field">
        Review note (required for replacement)
        <Textarea name="reviewReason" maxLength={1000} rows={4} />
      </label>
    </FormDialog>
  );
}
