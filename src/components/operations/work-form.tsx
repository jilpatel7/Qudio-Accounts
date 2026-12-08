"use client";
import { useState } from "react";
import { Input, Textarea } from "@/components/ui/controls";
import { FormDialog, mutate, formValues } from "./form-dialog";
import { RecordPicker, SelectField, type Option } from "./fields";
import { priorities } from "@/lib/operations";
import type { workItem } from "@/server/db/operations-schema";
export function WorkForm({
  firmId,
  clientId,
  engagementId,
  engagementName,
  record,
  assignee,
  reviewer,
}: {
  firmId: string;
  clientId?: string;
  engagementId?: string;
  engagementName?: string;
  record?: typeof workItem.$inferSelect;
  assignee?: Option;
  reviewer?: Option;
}) {
  const [parent, setParent] = useState<Option | undefined>(
    engagementId
      ? {
          id: engagementId,
          label: engagementName ?? "Current engagement",
          clientId,
        }
      : undefined,
  );
  return (
    <FormDialog
      title={record ? "Edit work" : "Give the next step an owner."}
      trigger={record ? "Edit work" : "New work"}
      description="Set a specific period, internal target and optional reviewer. Dates are entered by your firm."
      onSubmit={async (form, requestId) => {
        const result = await mutate(
          `/api/firm/${firmId}/work${record ? `/${record.id}` : ""}`,
          {
            ...formValues(form),
            engagementId:
              record?.engagementId ?? parent?.id ?? form.get("engagementId"),
            assigneeId: form.get("assigneeId") || null,
            reviewerId: form.get("reviewerId") || null,
            ...(record ? { version: record.version } : { requestId }),
          },
          record ? "PATCH" : "POST",
        );
        return `/firm/${firmId}/work/${(result.work ?? result.record).id}`;
      }}
    >
      <div className="op-form-grid">
        {!engagementId && !record && (
          <div className="op-wide">
            <RecordPicker
              firmId={firmId}
              clientId={clientId}
              type="engagements"
              initial={parent}
              name="engagementId"
              label="Engagement"
              onChange={setParent}
            />
          </div>
        )}
        <label className="op-field op-wide">
          Work title
          <Input
            name="title"
            required
            maxLength={150}
            defaultValue={record?.title}
            placeholder="e.g. Prepare monthly return"
          />
        </label>
        <label className="op-field">
          Period
          <Input
            name="period"
            required
            maxLength={64}
            defaultValue={record?.period}
            placeholder="e.g. November 2026"
          />
        </label>
        <SelectField
          name="priority"
          label="Priority"
          value={record?.priority ?? "normal"}
          options={priorities}
        />
        <label className="op-field">
          Internal target
          <Input
            name="targetDate"
            type="date"
            defaultValue={record?.targetDate ?? ""}
          />
        </label>
        <label className="op-field">
          Statutory due date (optional)
          <Input
            name="statutoryDate"
            type="date"
            defaultValue={record?.statutoryDate ?? ""}
          />
        </label>
        <div
          className="op-wide op-form-grid"
          key={parent?.id ?? record?.engagementId ?? "no-parent"}
        >
          <RecordPicker
            firmId={firmId}
            clientId={parent?.clientId ?? clientId}
            type="people"
            name="assigneeId"
            label="Assignee"
            initial={assignee}
            optional
          />
          <RecordPicker
            firmId={firmId}
            clientId={parent?.clientId ?? clientId}
            type="people"
            name="reviewerId"
            label="Reviewer"
            initial={reviewer}
            optional
          />
        </div>
        <p className="op-hint op-wide">
          Employees need client access first. Choose a different person as
          reviewer, or leave it to a firm manager.
        </p>
        <label className="op-field op-wide">
          Internal notes
          <Textarea
            name="internalNotes"
            maxLength={4000}
            rows={3}
            defaultValue={record?.internalNotes ?? ""}
          />
        </label>
      </div>
    </FormDialog>
  );
}
