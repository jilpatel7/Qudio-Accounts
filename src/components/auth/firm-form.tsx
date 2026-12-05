"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function FirmForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/firm/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          practiceType: data.get("practiceType"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (
          [
            "/login",
            "/verify-email",
            "/onboarding/security",
            "/login?security=required",
          ].includes(result.destination)
        ) {
          router.replace(result.destination);
          return;
        }
        setError(
          result.error || "We couldn’t create your firm. Please try again.",
        );
        return;
      }
      router.replace("/app");
      router.refresh();
    } catch {
      setError("We couldn’t connect. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="auth-form"
      method="post"
      onSubmit={submit}
      aria-busy={busy}
    >
      <div className="auth-field">
        <label htmlFor="firm-name">Firm name</label>
        <input
          id="firm-name"
          name="name"
          autoComplete="organization"
          maxLength={120}
          required
          placeholder="e.g. Patel & Associates"
        />
        <small>You can use your own name for a solo practice.</small>
      </div>
      <fieldset className="practice-choice">
        <legend>How do you work today?</legend>
        <label>
          <input
            type="radio"
            name="practiceType"
            value="solo"
            defaultChecked
            required
          />
          <span>
            <strong>On my own</strong>
            <small>A workspace ready for a solo practice.</small>
          </span>
        </label>
        <label>
          <input type="radio" name="practiceType" value="team" required />
          <span>
            <strong>With a team</strong>
            <small>Set up your firm first. Bring your team in later.</small>
          </span>
        </label>
      </fieldset>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button button-dark auth-submit"
        type="submit"
        disabled={busy}
      >
        {busy ? "Creating your firm…" : "Create firm workspace"}
      </button>
    </form>
  );
}
