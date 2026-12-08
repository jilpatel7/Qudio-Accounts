"use client";
import { useState } from "react";
import { Input, Textarea } from "@/components/ui/controls";
import {
  FormDialog,
  mutate,
  formValues,
} from "@/components/operations/form-dialog";
import {
  RecordPicker,
  SelectField,
  type Option,
} from "@/components/operations/fields";
import type { recurringRule } from "@/server/db/automation-schema";
export function RuleForm({
  firmId,
  record,
  engagementName,
  defaultAssignee,
}: {
  firmId: string;
  record?: typeof recurringRule.$inferSelect;
  engagementName?: string;
  defaultAssignee?: Option;
}) {
  const [parent, setParent] = useState<Option | undefined>(
      record
        ? {
            id: record.engagementId,
            label: engagementName ?? "Current engagement",
            clientId: record.clientId,
          }
        : undefined,
    ),
    template = record?.template as
      | {
          assigneeId?: string;
          reviewerId?: string;
          priority?: string;
          internalNotes?: string;
        }
      | undefined;
  return (
    <FormDialog
      trigger={record ? "Edit rule" : "New recurring rule"}
      title="Recurring work, with clear ownership"
      description="One work item per scheduled date. Day-of-month is preserved across shorter months; missed periods are caught up in bounded batches."
      onSubmit={async (form, requestId) => {
        await mutate(
          `/api/firm/${firmId}/automations${record ? `/${record.id}` : ""}`,
          {
            ...formValues(form),
            engagementId: parent?.id,
            assigneeId: form.get("assigneeId") || null,
            reviewerId: form.get("reviewerId") || null,
            ...(record ? { version: record.version } : { requestId }),
          },
          record ? "PATCH" : "POST",
        );
      }}
    >
      <div className="op-form-grid">
        <div className="op-wide">
          {record ? (
            <p className="op-hint">{engagementName}</p>
          ) : (
            <RecordPicker
              firmId={firmId}
              type="engagements"
              name="engagementId"
              label="Engagement"
              initial={parent}
              onChange={setParent}
            />
          )}
        </div>
        <label className="op-field op-wide">
          Work title
          <Input
            name="title"
            required
            maxLength={150}
            defaultValue={record?.title}
          />
        </label>
        <SelectField
          name="cadence"
          label="Frequency"
          value={record?.cadence ?? "monthly"}
          options={{
            monthly: "Monthly",
            quarterly: "Quarterly",
            annual: "Annual",
          }}
        />
        <label className="op-field">
          Next occurrence
          <Input
            type="date"
            name="nextDate"
            required
            defaultValue={record?.nextDate}
          />
        </label>
        <label className="op-field">
          Target: days after occurrence
          <Input
            type="number"
            name="targetOffset"
            min={0}
            max={365}
            required
            defaultValue={record?.targetOffset ?? 7}
          />
        </label>
        <label className="op-field">
          Statutory due: days after (optional)
          <Input
            type="number"
            name="statutoryOffset"
            min={0}
            max={365}
            defaultValue={record?.statutoryOffset ?? ""}
          />
        </label>
        <div className="op-wide op-form-grid" key={parent?.id}>
          <RecordPicker
            firmId={firmId}
            type="people"
            name="assigneeId"
            label="Assignee"
            clientId={parent?.clientId}
            initial={
              template?.assigneeId
                ? { id: template.assigneeId, label: "Current assignee" }
                : record
                  ? undefined
                  : defaultAssignee
            }
            optional
          />
          <RecordPicker
            firmId={firmId}
            type="people"
            name="reviewerId"
            label="Reviewer"
            clientId={parent?.clientId}
            initial={
              template?.reviewerId
                ? { id: template.reviewerId, label: "Current reviewer" }
                : undefined
            }
            optional
          />
        </div>
        <SelectField
          name="priority"
          label="Priority"
          value={template?.priority ?? "normal"}
          options={{
            low: "Low",
            normal: "Normal",
            high: "High",
            urgent: "Urgent",
          }}
        />
        <label className="op-field op-wide">
          Preparation notes
          <Textarea
            name="internalNotes"
            maxLength={4000}
            defaultValue={template?.internalNotes ?? ""}
          />
        </label>
      </div>
    </FormDialog>
  );
}
