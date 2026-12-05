"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search, ShieldCheck, X } from "lucide-react";
type Employee = { userId: string; name: string; email: string };
type Directory = {
  employees: Employee[];
  total: number;
  page: number;
  pages: number;
};
export function ClientAssignments({
  firmId,
  clientId,
  version,
  assigned,
}: {
  firmId: string;
  clientId: string;
  version: number;
  assigned: { userId: string; name: string }[];
}) {
  const router = useRouter(),
    abort = useRef<AbortController | null>(null);
  const [selected, setSelected] = useState(assigned),
    [directory, setDirectory] = useState<Directory | null>(null);
  const [query, setQuery] = useState(""),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const endpoint = `/api/firm/${firmId}/clients/${clientId}`;
  async function load(q: string, page = 1) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `${endpoint}/employees?${new URLSearchParams({ q, page: String(page) })}`,
        { signal: controller.signal },
      );
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(result.error || "Could not load employees.");
        return;
      }
      setDirectory(result);
      setQuery(q);
    } catch {
      if (!controller.signal.aborted)
        setError("Could not connect. Please try again.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    void load("");
    return () => abort.current?.abort();
  }, []);
  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${endpoint}/assignments`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version,
          userIds: selected.map((item) => item.userId),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not save client assignments.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="ws-panel">
      <div className="ws-panel-heading">
        <div>
          <h2>
            <ShieldCheck size={17} /> Staff access
          </h2>
          <p>
            Owners and admins have access. Assigned employees can view this
            client.
          </p>
        </div>
      </div>
      <div className="cl-assignment-body">
        <div className="cl-selected-staff">
          {selected.length ? (
            selected.map((person) => (
              <span key={person.userId}>
                {person.name}
                <button
                  type="button"
                  aria-label={`Unassign ${person.name}`}
                  disabled={saving}
                  onClick={() =>
                    setSelected((items) =>
                      items.filter((item) => item.userId !== person.userId),
                    )
                  }
                >
                  <X size={13} />
                </button>
              </span>
            ))
          ) : (
            <p>No employees assigned.</p>
          )}
        </div>
        <form
          className="cl-employee-search"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            void load(String(new FormData(event.currentTarget).get("q") ?? ""));
          }}
        >
          <label className="ws-visually-hidden" htmlFor="assignment-search">
            Search employees to assign
          </label>
          <input
            id="assignment-search"
            name="q"
            placeholder="Search employees by name or email"
            maxLength={80}
          />
          <button
            className="ws-button ws-button-white"
            type="submit"
            disabled={loading}
          >
            <Search size={15} />
            Search
          </button>
        </form>
        {loading ? (
          <p className="cl-helper" role="status">
            Loading employees...
          </p>
        ) : directory?.employees.length ? (
          <div className="cl-employee-list">
            {directory.employees.map((person) => (
              <label key={person.userId}>
                <input
                  type="checkbox"
                  checked={selected.some(
                    (item) => item.userId === person.userId,
                  )}
                  disabled={saving}
                  onChange={(event) =>
                    setSelected((items) =>
                      event.target.checked
                        ? [
                            ...items,
                            { userId: person.userId, name: person.name },
                          ]
                        : items.filter((item) => item.userId !== person.userId),
                    )
                  }
                />
                <span>
                  <strong>{person.name}</strong>
                  <small>{person.email}</small>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="cl-helper">
            {query
              ? "No employees match this search."
              : "No employee memberships yet. Owners and admins already have access."}
          </p>
        )}
        {directory && directory.pages > 1 && (
          <div className="cl-employee-pages">
            <button
              type="button"
              disabled={loading || directory.page === 1}
              onClick={() => void load(query, directory.page - 1)}
            >
              Previous
            </button>
            <span>
              Page {directory.page} of {directory.pages}
            </span>
            <button
              type="button"
              disabled={loading || directory.page === directory.pages}
              onClick={() => void load(query, directory.page + 1)}
            >
              Next
            </button>
          </div>
        )}
        <p className="cl-helper">
          Up to 50 employees can be assigned. Removing an assignment takes
          effect on their next request.
        </p>
        {error && (
          <p className="ws-form-error" role="alert">
            {error}
          </p>
        )}
        <div className="cl-assignment-footer">
          <button
            className="ws-button ws-button-primary"
            type="button"
            disabled={saving || loading || selected.length > 50}
            onClick={() => void save()}
          >
            {saving ? "Saving..." : "Save staff access"}
          </button>
        </div>
      </div>
    </section>
  );
}
