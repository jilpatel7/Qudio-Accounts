"use client";
import { Input, Textarea } from "@/components/ui/controls";
import { FormDialog, mutate, formValues } from "./form-dialog";
import { RecordPicker, SelectField } from "./fields";
import type { documentRequest } from "@/server/db/document-schema";
export function RequestForm({
  firmId,
  workId,
  clientId,
  record,
  canReview = true,
}: {
  firmId: string;
  workId?: string;
  clientId?: string;
  record?: typeof documentRequest.$inferSelect;
  canReview?: boolean;
}) {
  return (
    <FormDialog
      title={
        record ? "Edit document request" : "Ask for exactly what you need."
      }
      trigger={record ? "Edit request" : "New request"}
      description="Track required documents against a specific work item. Files need review before the request can be closed."
      onSubmit={async (form, requestId) => {
        const result = await mutate(
          record
            ? `/api/firm/${firmId}/documents/requests/${record.id}`
            : `/api/firm/${firmId}/work/${workId ?? form.get("workId")}/requests`,
          {
            ...formValues(form),
            required: !canReview
              ? (record?.required ?? true)
              : form.get("required") === "yes",
            minimumFiles: !canReview
              ? (record?.minimumFiles ?? 1)
              : Number(form.get("minimumFiles")),
            ...(record ? { version: record.version } : { requestId }),
          },
          record ? "PATCH" : "POST",
        );
        return `/firm/${firmId}/documents/requests/${(result.request ?? result.record).id}`;
      }}
    >
      <div className="op-form-grid">
        {!workId && (
          <div className="op-wide">
            <RecordPicker
              firmId={firmId}
              clientId={clientId}
              type="work"
              name="workId"
              label="Work item"
            />
          </div>
        )}
        <label className="op-field op-wide">
          Request title
          <Input
            name="title"
            required
            maxLength={150}
            defaultValue={record?.title}
            placeholder="e.g. Sales and purchase statements"
          />
        </label>
        <label className="op-field op-wide">
          Instructions
          <Textarea
            name="instructions"
            maxLength={2000}
            rows={4}
            defaultValue={record?.instructions ?? ""}
            placeholder="Include the period and any format requirements"
          />
        </label>
        <label className="op-field">
          Due date
          <Input
            type="date"
            name="dueDate"
            defaultValue={record?.dueDate ?? ""}
          />
        </label>
        {canReview && (
          <>
            <label className="op-field">
              Minimum accepted files
              <Input
                type="number"
                name="minimumFiles"
                min={1}
                max={20}
                required
                defaultValue={record?.minimumFiles ?? 1}
              />
            </label>
            <SelectField
              name="required"
              label="Completion requirement"
              value={record?.required === false ? "no" : "yes"}
              options={{ yes: "Required to complete work", no: "Optional" }}
            />
          </>
        )}
      </div>
    </FormDialog>
  );
}
