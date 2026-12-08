"use client";
import { Input, Textarea } from "@/components/ui/controls";
import {
  FormDialog,
  mutate,
  formValues,
} from "@/components/operations/form-dialog";
import type { preferences } from "@/server/settings";
type FullData = Awaited<ReturnType<typeof preferences>>;
type Data = {
  preferences: FullData["preferences"];
  workspace: Pick<FullData["workspace"], "id" | "name" | "timeZone">;
};
export function PreferencesForm({ data }: { data: Data }) {
  const p = data.preferences,
    firmId = data.workspace.id;
  return (
    <>
      <FormDialog
        trigger="Edit billing & preferences"
        title="Firm details and preferences"
        description="Billing details are copied into newly issued invoices. Existing issued invoices keep their saved details."
        onSubmit={async (form) => {
          await mutate(
            `/api/firm/${firmId}/preferences`,
            {
              ...formValues(form),
              version: p.version,
              emailReminders: form.get("emailReminders") === "on",
              inAppReminders: form.get("inAppReminders") === "on",
              reminderDays: Number(form.get("reminderDays")),
            },
            "PATCH",
          );
        }}
      >
        <div className="op-form-grid">
          {[
            [
              "legalName",
              "Legal / billing name",
              p.legalName ?? data.workspace.name,
            ],
            ["email", "Firm email", p.email],
            ["phone", "Phone", p.phone],
            ["gstin", "GSTIN", p.gstin],
            ["pan", "PAN", p.pan],
            [
              "invoicePrefix",
              "Invoice prefix (1-4 characters)",
              p.invoicePrefix,
            ],
            ["timeZone", "Time zone", data.workspace.timeZone],
          ].map(([name, label, value]) => (
            <label className="op-field" key={name}>
              {label}
              <Input
                name={name!}
                maxLength={name === "invoicePrefix" ? 4 : 150}
                defaultValue={value ?? ""}
                required={["legalName", "invoicePrefix", "timeZone"].includes(
                  name!,
                )}
              />
            </label>
          ))}
          <label className="op-field op-wide">
            Billing address
            <Textarea
              name="address"
              maxLength={1000}
              defaultValue={p.address ?? ""}
            />
          </label>
          <label className="op-field op-wide">
            Payment instructions
            <Textarea
              name="paymentInstructions"
              maxLength={2000}
              defaultValue={p.paymentInstructions ?? ""}
            />
          </label>
          <label className="op-field">
            Reminder lead days
            <Input
              type="number"
              name="reminderDays"
              min={0}
              max={30}
              required
              defaultValue={p.reminderDays}
            />
          </label>
          <div>
            <label className="op-checkbox">
              <input
                name="emailReminders"
                type="checkbox"
                defaultChecked={p.emailReminders}
              />{" "}
              Email reminders
            </label>
            <label className="op-checkbox">
              <input
                name="inAppReminders"
                type="checkbox"
                defaultChecked={p.inAppReminders}
              />{" "}
              In-app reminders
            </label>
          </div>
          <p className="op-hint op-wide">
            Email reminders are off by default. The background worker processes
            configured reminders and records their delivery status.
          </p>
        </div>
      </FormDialog>
      <FormDialog
        trigger="Upload firm logo"
        title="Add your firm's logo"
        description="PNG, JPEG or WebP, up to 1 MB. The logo remains in private storage."
        submit="Save logo"
        onSubmit={async (form) => {
          form.set("version", String(p.version));
          await mutate(`/api/firm/${firmId}/logo`, form);
        }}
      >
        <label className="op-field">
          Logo image
          <Input
            type="file"
            name="file"
            required
            accept=".png,.jpg,.jpeg,.webp"
          />
        </label>
      </FormDialog>
    </>
  );
}
