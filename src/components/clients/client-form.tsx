"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save, UserPlus } from "lucide-react";
import type { ClientProfile } from "@/lib/client-validation";
export function ClientForm({
  firmId,
  record,
}: {
  firmId: string;
  record?: ClientProfile & { id: string; version: number };
}) {
  const router = useRouter(),
    requestId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const base = `/firm/${firmId}/clients`;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    const profile = Object.fromEntries(
      ["name", "kind", "pan", "gstin", "email", "phone", "address"].map(
        (field) => [field, form.get(field) ?? ""],
      ),
    );
    try {
      const response = await fetch(
        `/api/firm/${firmId}/clients${record ? `/${record.id}` : ""}`,
        {
          method: record ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...profile,
            ...(record
              ? { version: record.version }
              : { requestId: requestId.current }),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(
          result.error || "Could not save this client. Please try again.",
        );
        return;
      }
      router.replace(`${base}/${result.client.id}`);
      router.refresh();
    } catch {
      setError("Could not connect. Your entries are still here; try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="cl-profile-form"
      method="post"
      onSubmit={submit}
      aria-busy={busy}
    >
      <div className="cl-form-section">
        <h2>The essentials</h2>
        <p>
          A client can be an individual or a business. Keep one record for all
          of their services.
        </p>
        <div className="cl-form-grid">
          <div className="ws-field cl-wide">
            <label htmlFor="client-name">
              Client name <span aria-hidden="true">*</span>
            </label>
            <input
              id="client-name"
              name="name"
              defaultValue={record?.name}
              required
              maxLength={150}
              autoComplete="organization"
              placeholder="Business or individual name"
            />
          </div>
          <div className="ws-field cl-wide">
            <label htmlFor="client-kind">Client type</label>
            <select
              id="client-kind"
              name="kind"
              defaultValue={record?.kind ?? "business"}
            >
              <option value="business">Business</option>
              <option value="individual">Individual</option>
            </select>
          </div>
          <div className="ws-field">
            <label htmlFor="client-email">
              General email <span>Optional</span>
            </label>
            <input
              id="client-email"
              name="email"
              type="email"
              defaultValue={record?.email ?? ""}
              maxLength={254}
              autoComplete="email"
              placeholder="accounts@example.com"
            />
          </div>
          <div className="ws-field">
            <label htmlFor="client-phone">
              Phone <span>Optional</span>
            </label>
            <input
              id="client-phone"
              name="phone"
              type="tel"
              defaultValue={record?.phone ?? ""}
              maxLength={25}
              autoComplete="tel"
              placeholder="Contact phone number"
            />
          </div>
        </div>
      </div>
      <div className="cl-form-section">
        <h2>Identifiers & address</h2>
        <p>
          These details are optional. Format checks do not verify PAN or GST
          registration.
        </p>
        <div className="cl-form-grid">
          <div className="ws-field">
            <label htmlFor="client-pan">PAN</label>
            <input
              className="cl-uppercase"
              id="client-pan"
              name="pan"
              defaultValue={record?.pan ?? ""}
              maxLength={10}
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="ABCDE1234F"
            />
          </div>
          <div className="ws-field">
            <label htmlFor="client-gstin">GSTIN</label>
            <input
              className="cl-uppercase"
              id="client-gstin"
              name="gstin"
              defaultValue={record?.gstin ?? ""}
              maxLength={15}
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="15-character GSTIN"
            />
          </div>
          <div className="ws-field cl-wide">
            <label htmlFor="client-address">Address</label>
            <textarea
              id="client-address"
              name="address"
              defaultValue={record?.address ?? ""}
              maxLength={800}
              rows={3}
              autoComplete="street-address"
              placeholder="Street, city, state and postal code"
            />
          </div>
        </div>
      </div>
      {error && (
        <p className="ws-form-error cl-form-error" role="alert">
          {error}{" "}
          <button
            type="button"
            className="cl-text-button"
            onClick={() => router.refresh()}
          >
            Reload latest data
          </button>
        </p>
      )}
      <div className="cl-form-footer">
        <Link
          className="ws-button ws-button-white"
          href={record ? `${base}/${record.id}` : base}
        >
          Cancel
        </Link>
        <button
          className="ws-button ws-button-primary"
          type="submit"
          disabled={busy}
        >
          {busy ? (
            <LoaderCircle size={16} className="ws-spin" />
          ) : record ? (
            <Save size={16} />
          ) : (
            <UserPlus size={16} />
          )}
          {busy ? "Saving..." : record ? "Save client" : "Create client"}
        </button>
      </div>
    </form>
  );
}
