"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";
import { mutate } from "@/components/operations/form-dialog";
type Preview = {
  rows: {
    row: number;
    profile: {
      name: string;
      kind: string;
      pan: string | null;
      gstin: string | null;
    } | null;
    error: string | null;
  }[];
  valid: number;
  errors: number;
};
export function ClientImport({ firmId }: { firmId: string }) {
  const router = useRouter(),
    [csv, setCSV] = useState(""),
    [preview, setPreview] = useState<Preview>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState(""),
    nonce = useRef<string | null>(null);
  async function submit(confirm = false) {
    setBusy(true);
    setError("");
    try {
      nonce.current ??= crypto.randomUUID();
      const result = await mutate(`/api/firm/${firmId}/clients/import`, {
        csv,
        confirm,
        requestId: nonce.current,
      });
      if (confirm) {
        setDone(
          `${result.created} clients added. ${result.processed} rows processed.`,
        );
        setPreview(undefined);
        setCSV("");
        nonce.current = null;
        router.refresh();
      } else setPreview(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ws-panel op-card ca-settings-section">
      <h2>Import clients from a spreadsheet</h2>
      <p className="op-muted">
        Use the CSV template, preview every row, then confirm. Up to 200 clients
        per file; existing clients are never overwritten.
      </p>
      <div className="op-action-row">
        <a className="op-text-link" href={`/api/firm/${firmId}/clients/import`}>
          Download CSV template
        </a>
        <label className="op-field">
          CSV file
          <Input
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={async (e) => {
              setError("");
              setDone("");
              setPreview(undefined);
              nonce.current = null;
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 262144) {
                setError("Use a CSV file up to 256 KB.");
                return;
              }
              setCSV(await f.text());
            }}
          />
        </label>
        <Button disabled={busy || !csv} onClick={() => submit(false)}>
          Preview import
        </Button>
      </div>
      {preview && (
        <>
          <p className="op-hint">
            {preview.valid} valid / {preview.errors} errors
          </p>
          <div className="ca-import-preview">
            <table className="ws-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Client</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>{r.profile?.name ?? "Invalid client"}</td>
                    <td>{r.error ?? "Ready to import"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            disabled={busy || !!preview.errors}
            onClick={() => submit(true)}
          >
            {busy ? "Importing..." : `Confirm ${preview.valid} clients`}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="op-error">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="op-notice">
          {done}
        </p>
      )}
    </section>
  );
}
