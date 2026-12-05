"use client";
import { Archive, ArchiveRestore, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function ArchiveClientButton({
  firmId,
  clientId,
  name,
  archived,
  version,
}: {
  firmId: string;
  clientId: string;
  name: string;
  archived: boolean;
  version: number;
}) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function change() {
    if (
      busy ||
      (!archived &&
        !window.confirm(
          `Archive ${name}? Its details, contacts and history will be kept. Restore it before making further changes.`,
        ))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/firm/${firmId}/clients/${clientId}/archive`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ archived: !archived, version }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not change this client status.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cl-archive-action">
      <button
        className="ws-button ws-button-white"
        type="button"
        onClick={change}
        disabled={busy}
      >
        {busy ? (
          <LoaderCircle size={16} className="ws-spin" />
        ) : archived ? (
          <ArchiveRestore size={16} />
        ) : (
          <Archive size={16} />
        )}
        {archived ? "Restore client" : "Archive"}
      </button>
      {error && (
        <p role="alert" className="ws-form-error">
          {error}
        </p>
      )}
    </div>
  );
}
