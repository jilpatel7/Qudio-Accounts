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
import type { deadline } from "@/server/db/compliance-schema";
const statuses = {
  pending: "Pending filing",
  filed: "Filed",
  acknowledged: "Acknowledged",
  not_applicable: "Not applicable",
};
export function DeadlineForm({
  firmId,
  clientId,
  record,
}: {
  firmId: string;
  clientId?: string;
  record?: typeof deadline.$inferSelect;
}) {
  const [selected, setSelected] = useState<Option>();
  return (
    <FormDialog
      trigger={record ? "Edit filing" : "New filing deadline"}
      title={record ? "Update filing progress" : "Track a filing deadline"}
      description="Enter dates verified by your firm. Completing work does not automatically mark a filing as submitted."
      onSubmit={async (form, requestId) => {
        const result = await mutate(
          `/api/firm/${firmId}/compliance${record ? `/${record.id}` : ""}`,
          {
            ...formValues(form),
            clientId: clientId ?? selected?.id,
            workId: form.get("workId") || null,
            ...(record ? { version: record.version } : { requestId }),
          },
          record ? "PATCH" : "POST",
        );
        return `/firm/${firmId}/compliance/${result.id}`;
      }}
    >
      <div className="op-form-grid">
        {!clientId && (
          <div className="op-wide">
            <RecordPicker
              initial={selected}
              firmId={firmId}
              type="clients"
              name="clientId"
              label="Client"
              onChange={setSelected}
            />
          </div>
        )}
        <label className="op-field op-wide">
          Filing / obligation
          <Input
            name="title"
            required
            maxLength={150}
            defaultValue={record?.title}
            placeholder="e.g. Monthly GST filing"
          />
        </label>
        <label className="op-field">
          Period
          <Input
            name="period"
            required
            maxLength={64}
            defaultValue={record?.period}
          />
        </label>
        <SelectField
          name="status"
          label="Filing status"
          value={record?.status ?? "pending"}
          options={statuses}
        />
        <label className="op-field">
          Statutory due date
          <Input
            type="date"
            required
            name="dueDate"
            defaultValue={record?.dueDate}
          />
        </label>
        <label className="op-field">
          Internal target
          <Input
            type="date"
            name="targetDate"
            defaultValue={record?.targetDate ?? ""}
          />
        </label>
        <div className="op-wide" key={selected?.id ?? clientId}>
          <RecordPicker
            firmId={firmId}
            clientId={clientId ?? selected?.id}
            type="work"
            name="workId"
            label="Related work (optional)"
            initial={
              record?.workId
                ? { id: record.workId, label: "Linked work" }
                : undefined
            }
            optional
          />
        </div>
        <label className="op-field">
          Filed on
          <Input
            type="date"
            name="filedOn"
            defaultValue={record?.filedOn ?? ""}
          />
        </label>
        <label className="op-field">
          Acknowledgement reference
          <Input
            name="reference"
            maxLength={300}
            defaultValue={record?.reference ?? ""}
          />
        </label>
        <label className="op-field op-wide">
          Notes / reason
          <Textarea
            name="notes"
            maxLength={2000}
            defaultValue={record?.notes ?? ""}
          />
        </label>
      </div>
    </FormDialog>
  );
}
