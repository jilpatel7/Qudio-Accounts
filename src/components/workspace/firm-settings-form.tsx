"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, Save } from "lucide-react";
export function FirmSettingsForm({
  firmId,
  name,
  practiceType,
}: {
  firmId: string;
  name: string;
  practiceType: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const response = await fetch(`/api/firm/${firmId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          practiceType: data.get("practiceType"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(
          result.error || "Could not save your firm details. Please try again.",
        );
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="ws-settings-form"
      onSubmit={submit}
      method="post"
      aria-busy={busy}
      onChange={() => setSaved(false)}
    >
      <div className="ws-field">
        <label htmlFor="settings-name">Firm name</label>
        <input
          id="settings-name"
          name="name"
          defaultValue={name}
          required
          maxLength={120}
          autoComplete="organization"
        />
        <small>The name shown throughout your workspace.</small>
      </div>
      <fieldset className="ws-practice-options">
        <legend>Practice type</legend>
        <label>
          <input
            type="radio"
            name="practiceType"
            value="solo"
            defaultChecked={practiceType === "solo"}
          />
          <span>
            <strong>Solo practice</strong>
            <small>You lead the work, at your pace.</small>
          </span>
        </label>
        <label>
          <input
            type="radio"
            name="practiceType"
            value="team"
            defaultChecked={practiceType === "team"}
          />
          <span>
            <strong>Team practice</strong>
            <small>A shared workspace for your people.</small>
          </span>
        </label>
      </fieldset>
      {error && (
        <p className="ws-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="ws-form-footer">
        <span role="status">
          {saved && (
            <>
              <Check size={16} />
              Firm details saved.
            </>
          )}
        </span>
        <button
          className="ws-button ws-button-primary"
          type="submit"
          disabled={busy}
        >
          {busy ? (
            <LoaderCircle className="ws-spin" size={16} />
          ) : (
            <Save size={16} />
          )}
          {busy ? "Saving..." : "Save changes"}
        </button>
      </div>
    </form>
  );
}
