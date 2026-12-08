"use client";
import { Input, Textarea } from "@/components/ui/controls";
import { FormDialog, mutate, formValues } from "./form-dialog";
import { RecordPicker, SelectField } from "./fields";
import { cadences, categories } from "@/lib/operations";
import type { engagement } from "@/server/db/operations-schema";
export function EngagementForm({
  firmId,
  clientId,
  record,
}: {
  firmId: string;
  clientId?: string;
  record?: typeof engagement.$inferSelect;
}) {
  return (
    <FormDialog
      title={record ? "Edit engagement" : "A service, with a clear scope."}
      trigger={record ? "Edit engagement" : "New engagement"}
      description="Connect a client to a service. Create work separately for each period or assignment."
      onSubmit={async (form, requestId) => {
        const result = await mutate(
          `/api/firm/${firmId}/engagements${record ? `/${record.id}` : ""}`,
          {
            ...formValues(form),
            clientId: clientId || form.get("clientId"),
            ...(record ? { version: record.version } : { requestId }),
          },
          record ? "PATCH" : "POST",
        );
        return `/firm/${firmId}/engagements/${(result.engagement ?? result.record).id}`;
      }}
    >
      <div className="op-form-grid">
        {!clientId && !record && (
          <div className="op-wide">
            <RecordPicker
              firmId={firmId}
              type="clients"
              name="clientId"
              label="Client"
            />
          </div>
        )}
        <label className="op-field op-wide">
          Service name
          <Input
            name="name"
            required
            maxLength={150}
            defaultValue={record?.name}
            placeholder="e.g. GST compliance"
          />
        </label>
        <SelectField
          name="category"
          label="Category"
          value={record?.category ?? "tax"}
          options={categories}
        />
        <SelectField
          name="cadence"
          label="Frequency"
          value={record?.cadence ?? "monthly"}
          options={cadences}
        />
        <label className="op-field">
          Starts on
          <Input
            name="startsOn"
            type="date"
            required
            defaultValue={record?.startsOn}
          />
        </label>
        <label className="op-field">
          Ends on (optional)
          <Input
            name="endsOn"
            type="date"
            defaultValue={record?.endsOn ?? ""}
          />
        </label>
        <label className="op-field op-wide">
          Scope & notes
          <Textarea
            name="description"
            maxLength={2000}
            rows={4}
            defaultValue={record?.description ?? ""}
            placeholder="What this service includes"
          />
        </label>
      </div>
    </FormDialog>
  );
}
