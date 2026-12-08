"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Command, Search, X } from "lucide-react";
import type { SearchRecord } from "@/server/search";
import { WorkspaceIcon } from "./icons";
import { workspaceModules } from "./modules";

type Results = {
  records: SearchRecord[];
  page: number;
  pages: number;
  total: number;
};
const recordLabels: Record<string, string> = {
  client: "Client",
  engagement: "Engagement",
  work: "Work & Tasks",
  document: "Document",
  request: "Document request",
  deadline: "Compliance deadline",
  invoice: "Invoice",
};

export function WorkspaceSearch({
  firmId,
  role,
  dialog,
  query,
  onQueryChange,
}: {
  firmId: string;
  role: string;
  dialog: RefObject<HTMLDialogElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const normalized = query.trim();
  const ready = normalized.length >= 2 && term === normalized;

  useEffect(() => {
    setTerm("");
    setResults(null);
    setPage(1);
    setError("");
    root.current?.scrollTo(0, 0);
    if (normalized.length < 2) return;
    const timer = setTimeout(() => setTerm(normalized), 250);
    return () => clearTimeout(timer);
  }, [normalized, firmId]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function fetchResults() {
      try {
        const response = await fetch(
          `/api/firm/${firmId}/search?q=${encodeURIComponent(term)}&page=${page}`,
          {
            signal: controller.signal,
            cache: "no-store",
          },
        );
        if (!response.ok)
          throw new Error(
            response.status === 401 || response.status === 403
              ? "Your access has changed. Refresh the workspace to continue."
              : "Search is unavailable. Please try again.",
          );
        const data: Results = await response.json();
        if (controller.signal.aborted) return;
        setResults((previous) => {
          const records =
            page === 1
              ? data.records
              : [...(previous?.records ?? []), ...data.records];
          const unique = new Map(
            records.map((record) => [`${record.kind}:${record.id}`, record]),
          );
          return { ...data, records: [...unique.values()] };
        });
      } catch (failure) {
        if (controller.signal.aborted) return;
        setResults(null);
        setError(
          failure instanceof Error
            ? failure.message
            : "Search is unavailable. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void fetchResults();
    return () => controller.abort();
  }, [firmId, term, ready, page, retry]);

  const hasMore = ready && !!results && results.page < results.pages;
  useEffect(() => {
    if (!hasMore || !results || loading || error || !sentinel.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setPage(results.page + 1);
        }
      },
      { root: root.current, rootMargin: "100px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, loading, error, results]);

  const shortcuts =
    normalized.length === 0
      ? workspaceModules.filter(
          (item) =>
            !["billing", "automations"].includes(item.slug) ||
            ["owner", "admin"].includes(role),
        )
      : [];
  return (
    <dialog
      className="ws-search-dialog"
      ref={dialog}
      aria-labelledby="workspace-search-title"
      onClose={() => onQueryChange("")}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className="ws-search-heading">
        <Search size={20} />
        <label
          id="workspace-search-title"
          className="ws-visually-hidden"
          htmlFor="workspace-search"
        >
          Search workspace records
        </label>
        <input
          id="workspace-search"
          placeholder="Search clients, work, documents..."
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            const firstResult =
              root.current?.querySelector<HTMLAnchorElement>("a");
            if (event.key === "ArrowDown" && firstResult) {
              event.preventDefault();
              firstResult.focus();
            } else if (event.key === "Enter" && firstResult) {
              event.preventDefault();
              firstResult.click();
            }
          }}
          autoComplete="off"
          maxLength={100}
        />
        <button
          className="ws-icon-button"
          type="button"
          aria-label="Close search"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} />
        </button>
      </div>
      <div
        className="ws-search-results"
        ref={root}
        aria-busy={ready && loading}
      >
        {shortcuts.map((item) => (
          <Link
            key={item.slug}
            href={`/firm/${firmId}${item.slug ? `/${item.slug}` : ""}`}
            onClick={() => dialog.current?.close()}
          >
            <WorkspaceIcon name={item.icon} />
            <span>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
            </span>
          </Link>
        ))}
        {ready &&
          results?.records.map((record) => (
            <Link
              key={`${record.kind}:${record.id}`}
              href={record.href}
              onClick={() => dialog.current?.close()}
            >
              <Search size={18} aria-hidden="true" />
              <span>
                <strong>{record.title}</strong>
                <small>
                  {recordLabels[record.kind] ?? record.kind} · {record.detail}
                </small>
              </span>
            </Link>
          ))}
        <div role="status" className="ws-search-status">
          {normalized.length === 1 && (
            <p>Type at least two characters to search.</p>
          )}
          {normalized.length >= 2 && (!ready || loading) && (
            <p>{results ? "Loading more results..." : "Searching..."}</p>
          )}
          {ready && !loading && !error && results?.total === 0 && (
            <p>No matching records. Try another name.</p>
          )}
          {ready && !loading && results && results.total > 0 && !hasMore && (
            <p>All {results.records.length} matching records shown.</p>
          )}
        </div>
        {error && (
          <div className="ws-search-status" role="alert">
            <p>{error}</p>
            <button
              className="ws-button ws-button-subtle"
              type="button"
              onClick={() => {
                setPage(1);
                setRetry((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
        {hasMore && results && !error && (
          <div ref={sentinel} className="ws-search-more">
            <button
              className="ws-button ws-button-subtle"
              type="button"
              disabled={loading}
              onClick={() => setPage(results.page + 1)}
            >
              Load more results
            </button>
          </div>
        )}
      </div>
      <div className="ws-search-hint">
        <Command size={13} />
        Navigate with Tab. Press Enter to open or Esc to close.
      </div>
    </dialog>
  );
}
