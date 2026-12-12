"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "@/components/operations/form-dialog";

export function PortalUpload({
  endpoint,
  documentId,
  expectedVersion,
}: {
  endpoint: string;
  documentId?: string;
  expectedVersion?: number;
}) {
  const attemptKey = useRef<string | null>(null);
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const element = event.currentTarget,
      form = new FormData(element),
      file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > 20 * 1024 * 1024) {
      setError("Choose a file up to 20 MiB.");
      return;
    }
    attemptKey.current ??= crypto.randomUUID();
    form.set("requestKey", attemptKey.current);
    if (documentId) {
      form.set("documentId", documentId);
      form.set("expectedVersion", String(expectedVersion));
    }
    setBusy(true);
    setError("");
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint);
    xhr.timeout = 120000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        setProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => {
      setError(
        "Connection lost. Reload to check whether the file arrived before retrying.",
      );
      setBusy(false);
    };
    xhr.ontimeout = () => {
      setError(
        "The upload timed out. Reload to check its status before retrying.",
      );
      setBusy(false);
    };
    xhr.onload = () => {
      setBusy(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        element.reset();
        attemptKey.current = null;
        setProgress(0);
        router.refresh();
      } else {
        let message = "Upload failed. Please try again.";
        try {
          message = JSON.parse(xhr.responseText).error ?? message;
        } catch {}
        setError(message);
      }
    };
    xhr.send(form);
  }
  return (
    <form
      method="post"
      encType="multipart/form-data"
      onSubmit={submit}
      className="pt-upload"
      aria-busy={busy}
    >
      <label>
        {documentId ? "Replacement file" : "Choose a document"}
        <input
          type="file"
          onChange={() => {
            attemptKey.current = null;
          }}
          name="file"
          required
          disabled={busy}
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx"
        />
      </label>
      <p className="pt-muted">
        PDF, images, text, CSV, Word or Excel. Up to 20 MiB per file.
      </p>
      {busy && (
        <>
          <progress value={progress} max={100} />
          <p role="status">
            {progress < 100
              ? `Uploading ${progress}%`
              : "Saving your document…"}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      <button className="pt-button" disabled={busy}>
        {busy
          ? "Uploading…"
          : documentId
            ? "Upload replacement"
            : "Upload document"}
      </button>
    </form>
  );
}
export function EmailPreference({
  endpoint,
  enabled,
}: {
  endpoint: string;
  enabled: boolean;
}) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="pt-preference">
      <label>
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={async (event) => {
            setBusy(true);
            setError("");
            try {
              await mutate(endpoint, { emailUpdates: event.target.checked });
              router.refresh();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Could not save preference.",
              );
            } finally {
              setBusy(false);
            }
          }}
        />{" "}
        Email me firm updates and due reminders for this business
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function ReadNotice({ endpoint }: { endpoint: string }) {
  const router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <button
        className="pt-link-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await mutate(endpoint, {});
            router.refresh();
          } catch {
            setError("Could not mark as read.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Mark as read
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function PortalPrint() {
  return (
    <button className="pt-button pt-no-print" onClick={() => window.print()}>
      Print / save PDF
    </button>
  );
}
