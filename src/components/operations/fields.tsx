"use client";
import { useEffect, useId, useState } from "react";
import { Search, ChevronDown, LoaderCircle } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button, Input } from "@/components/ui/controls";
export function SelectField({
  name,
  value,
  options,
  label,
  onChange,
}: {
  name: string;
  value: string;
  options: Record<string, string>;
  label: string;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  return (
    <label className="op-field" htmlFor={id}>
      <span>{label}</span>
      <Select
        name={name}
        defaultValue={
          Object.hasOwn(options, value)
            ? value
            : Object.hasOwn(options, "all")
              ? "all"
              : Object.keys(options)[0]
        }
        onValueChange={onChange}
      >
        <SelectTrigger id={id} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(options).map(([key, text]) => (
            <SelectItem key={key} value={key || "all"}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
export type Option = {
  id: string;
  label: string;
  detail?: string;
  clientId?: string;
};
type Options = { records: Option[]; page: number; pages: number };
export function RecordPicker({
  firmId,
  type,
  name,
  label,
  initial,
  clientId,
  onChange,
  optional = false,
}: {
  firmId: string;
  type: "clients" | "engagements" | "work" | "people";
  name: string;
  label: string;
  initial?: Option;
  clientId?: string;
  onChange?: (value: Option | undefined) => void;
  optional?: boolean;
}) {
  const [selected, setSelected] = useState(initial),
    [open, setOpen] = useState(false),
    [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [data, setData] = useState<Options>(),
    [error, setError] = useState("");
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setData(undefined);
    setError("");
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/firm/${firmId}/operations/options?${new URLSearchParams({ type, q, page: String(page), clientId: clientId || "" })}`,
          { signal: controller.signal },
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setData(result);
      } catch (error) {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error ? error.message : "Could not load choices.",
          );
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, firmId, type, q, page, clientId]);
  return (
    <div className="op-field">
      <span id={id}>{label}</span>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button type="button" className="op-picker" aria-labelledby={id}>
            <span>{selected?.label ?? `Choose ${label.toLowerCase()}`}</span>
            <ChevronDown size={16} />
          </button>
        </DialogTrigger>
        <DialogContent className="op-picker-dialog">
          <DialogTitle>Choose {label.toLowerCase()}</DialogTitle>
          <DialogDescription>
            Search the current records available to your account.
          </DialogDescription>
          <div className="op-picker-search">
            <Search size={17} />
            <Input
              aria-label={`Search ${label}`}
              autoFocus
              placeholder="Search by name"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="op-picker-results">
            {error ? (
              <p role="alert">{error}</p>
            ) : !data ? (
              <p>
                <LoaderCircle size={16} className="op-spinner" /> Loading...
              </p>
            ) : data.records.length ? (
              data.records.map((record) => (
                <button
                  type="button"
                  key={record.id}
                  onClick={() => {
                    setSelected(record);
                    onChange?.(record);
                    setOpen(false);
                  }}
                >
                  <strong>{record.label}</strong>
                  <span>{record.detail}</span>
                </button>
              ))
            ) : (
              <p>
                No matching records.{" "}
                {type === "people" &&
                  "Assign employees to this client in Contacts & Access first."}
              </p>
            )}
          </div>
          <div className="op-picker-pagination">
            <Button
              type="button"
              variant="secondary"
              disabled={!data || page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>{data ? `${data.page} / ${data.pages}` : "..."}</span>
            <Button
              type="button"
              variant="secondary"
              disabled={!data || page >= data.pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {optional && selected && (
        <button
          className="op-text-button"
          type="button"
          onClick={() => {
            setSelected(undefined);
            onChange?.(undefined);
          }}
        >
          Clear selection
        </button>
      )}
    </div>
  );
}
