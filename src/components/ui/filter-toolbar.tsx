"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import * as Collapsible from "@radix-ui/react-collapsible";
import {
  Check,
  ChevronDown,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button, Input } from "./controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
import "./filter-toolbar.css";

type SearchField = {
  value: string;
  label?: string;
  placeholder?: string;
  maxLength?: number;
};

export function FilterToolbar({
  action,
  resetHref,
  search,
  preserve = {},
  children,
  advanced,
  advancedActiveCount = 0,
  summary,
  submitLabel = "Apply filters",
}: {
  action: string;
  resetHref: string;
  search?: SearchField;
  preserve?: Record<string, string>;
  children?: ReactNode;
  advanced?: ReactNode;
  advancedActiveCount?: number;
  summary?: ReactNode;
  submitLabel?: string;
}) {
  const searchId = useId();
  const [moreOpen, setMoreOpen] = useState(advancedActiveCount > 0);
  const [revision, setRevision] = useState(0);
  return (
    <Collapsible.Root open={moreOpen} onOpenChange={setMoreOpen} asChild>
      <form
        key={revision}
        action={action}
        method="get"
        className="filter-toolbar"
        aria-label="Search and filter records"
      >
        {Object.entries(preserve).map(([name, value]) => (
          <input type="hidden" key={name} name={name} value={value} />
        ))}
        <div className="filter-toolbar-main">
          {search && (
            <label className="filter-field filter-search" htmlFor={searchId}>
              <span>{search.label ?? "Search"}</span>
              <div className="filter-search-control">
                <Search size={17} aria-hidden="true" />
                <Input
                  id={searchId}
                  name="q"
                  type="search"
                  placeholder={search.placeholder ?? "Search records…"}
                  defaultValue={search.value}
                  maxLength={search.maxLength ?? 100}
                />
              </div>
            </label>
          )}
          {children}
          {advanced && (
            <Collapsible.Trigger asChild>
              <Button type="button" variant="secondary" className="filter-more">
                <SlidersHorizontal size={15} aria-hidden="true" />
                More filters
                {advancedActiveCount > 0 && (
                  <span className="filter-active-count">{advancedActiveCount}</span>
                )}
                <ChevronDown
                  size={14}
                  className="filter-more-chevron"
                  aria-hidden="true"
                />
              </Button>
            </Collapsible.Trigger>
          )}
          <div className="filter-actions">
            <Button type="submit">
              <Check size={15} aria-hidden="true" />
              {submitLabel}
            </Button>
            <Link
              className="filter-clear"
              href={resetHref}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Clear filters
            </Link>
          </div>
        </div>
        {advanced && (
          <Collapsible.Content
            forceMount
            className="filter-advanced"
            inert={!moreOpen}
          >
            <div className="filter-advanced-clip">
              <div className="filter-advanced-fields">{advanced}</div>
            </div>
          </Collapsible.Content>
        )}
        {summary && <div className="filter-summary">{summary}</div>}
      </form>
    </Collapsible.Root>
  );
}

export function FilterSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: Record<string, string>;
}) {
  const id = useId();
  const [selected, setSelected] = useState(
    Object.hasOwn(options, value) ? value : Object.keys(options)[0],
  );
  return (
    <div className="filter-field">
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={selected} />
      <Select
        value={selected || "__any"}
        onValueChange={(next) => setSelected(next === "__any" ? "" : next)}
      >
        <SelectTrigger id={id} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(options).map(([key, text]) => (
            <SelectItem key={key} value={key || "__any"}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function FilterDateField({
  name,
  label,
  value,
  type = "date",
  required = false,
}: {
  name: string;
  label: string;
  value: string;
  type?: "date" | "month";
  required?: boolean;
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <Input name={name} type={type} defaultValue={value} required={required} />
    </label>
  );
}
