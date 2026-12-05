"use client";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
export function ClientTypeFilter({ value }: { value: string }) {
  const [kind, setKind] = useState(value || "all");
  return (
    <div>
      <label className="ws-visually-hidden" htmlFor="client-filter">
        Client type
      </label>
      <input type="hidden" name="kind" value={kind === "all" ? "" : kind} />
      <Select value={kind} onValueChange={setKind}>
        <SelectTrigger id="client-filter" aria-label="Client type">
          <SelectValue>
            {kind === "business"
              ? "Business"
              : kind === "individual"
                ? "Individual"
                : "All types"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All types</SelectItem>
          <SelectItem value="business">Business</SelectItem>
          <SelectItem value="individual">Individual</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
