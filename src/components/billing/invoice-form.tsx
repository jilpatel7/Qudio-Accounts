"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, Input, Textarea } from "@/components/ui/controls";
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
import {
  invoiceProfile,
  money,
  taxModes,
  type InvoiceLine,
} from "@/lib/billing";
import type { invoice } from "@/server/db/billing-schema";
type LineInput = Pick<
  InvoiceLine,
  "description" | "sac" | "quantity" | "rate" | "discountRate" | "taxRate"
>;
const blank = (): LineInput => ({
  description: "",
  sac: "",
  quantity: "1",
  rate: "0",
  discountRate: "0",
  taxRate: "0",
});
export function InvoiceForm({
  firmId,
  clientId,
  record,
  today,
}: {
  firmId: string;
  clientId?: string;
  record?: typeof invoice.$inferSelect;
  today: string;
}) {
  const [selected, setSelected] = useState<Option>(),
    [lines, setLines] = useState<LineInput[]>(
      record ? (record.lines as InvoiceLine[]) : [blank()],
    ),
    [taxMode, setTaxMode] = useState(record?.taxMode ?? "none");
  let preview = "Add line details to calculate the total.";
  try {
    preview = money(
      invoiceProfile({
        lines,
        taxMode,
        issuedOn: today,
        dueDate: today,
        placeOfSupply: "preview",
      }).total,
    );
  } catch {}
  function update(index: number, field: keyof LineInput, value: string) {
    setLines((previous) =>
      previous.map((row, i) =>
        i === index ? { ...row, [field]: value } : row,
      ),
    );
  }
  return (
    <FormDialog
      title={
        record ? "Edit invoice draft" : "Create a professional-fee invoice"
      }
      trigger={record ? "Edit draft" : "New invoice"}
      description="Draft first. Issue when the details are final. Tax treatment and rates are entered by your firm."
      submit="Save draft"
      onSubmit={async (form, requestId) => {
        const result = await mutate(
          `/api/firm/${firmId}/billing${record ? `/${record.id}` : ""}`,
          {
            ...formValues(form),
            clientId: clientId ?? selected?.id,
            lines,
            ...(record ? { version: record.version } : { requestId }),
          },
          record ? "PATCH" : "POST",
        );
        return `/firm/${firmId}/billing/${result.id}`;
      }}
    >
      <div className="op-form-grid">
        {!clientId && (
          <div className="op-wide">
            <RecordPicker
              firmId={firmId}
              type="clients"
              name="clientId"
              label="Client"
              initial={selected}
              onChange={setSelected}
            />
          </div>
        )}
        <label className="op-field">
          Invoice date
          <Input
            name="issuedOn"
            type="date"
            defaultValue={record?.issuedOn ?? today}
            required
          />
        </label>
        <label className="op-field">
          Payment due
          <Input
            name="dueDate"
            type="date"
            defaultValue={record?.dueDate ?? today}
            required
          />
        </label>
        <SelectField
          name="taxMode"
          label="Tax treatment"
          value={taxMode}
          options={taxModes}
          onChange={setTaxMode}
        />
        <label className="op-field">
          Place of supply
          <Input
            name="placeOfSupply"
            maxLength={100}
            defaultValue={record?.placeOfSupply ?? ""}
            placeholder="State / code"
          />
        </label>
        <div className="op-wide ca-invoice-lines">
          {lines.map((line, index) => (
            <div className="ca-invoice-line" key={index}>
              <div className="op-card-heading">
                <strong>Line {index + 1}</strong>
                {lines.length > 1 && (
                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={`Remove line ${index + 1}`}
                    onClick={() =>
                      setLines(lines.filter((_, i) => i !== index))
                    }
                  >
                    <X size={15} />
                  </Button>
                )}
              </div>
              <label className="op-field">
                Description
                <Input
                  value={line.description}
                  required
                  maxLength={300}
                  onChange={(e) => update(index, "description", e.target.value)}
                />
              </label>
              <div className="op-form-grid">
                <label className="op-field">
                  SAC (optional)
                  <Input
                    value={line.sac ?? ""}
                    maxLength={8}
                    onChange={(e) => update(index, "sac", e.target.value)}
                  />
                </label>
                <label className="op-field">
                  Quantity
                  <Input
                    value={line.quantity}
                    inputMode="decimal"
                    required
                    onChange={(e) => update(index, "quantity", e.target.value)}
                  />
                </label>
                <label className="op-field">
                  Rate (INR)
                  <Input
                    value={line.rate}
                    inputMode="decimal"
                    required
                    onChange={(e) => update(index, "rate", e.target.value)}
                  />
                </label>
                <label className="op-field">
                  Discount %
                  <Input
                    value={line.discountRate}
                    inputMode="decimal"
                    onChange={(e) =>
                      update(index, "discountRate", e.target.value)
                    }
                  />
                </label>
                <label className="op-field">
                  Tax %
                  <Input
                    value={line.taxRate}
                    inputMode="decimal"
                    onChange={(e) => update(index, "taxRate", e.target.value)}
                  />
                </label>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={lines.length >= 50}
            onClick={() => setLines([...lines, blank()])}
          >
            <Plus size={15} />
            Add line
          </Button>
          <p className="ca-invoice-preview">
            Draft total <strong>{preview}</strong>
          </p>
        </div>
        <label className="op-field op-wide">
          Invoice notes
          <Textarea
            name="notes"
            rows={3}
            maxLength={2000}
            defaultValue={record?.notes ?? ""}
          />
        </label>
      </div>
    </FormDialog>
  );
}
export function InvoiceDecision({
  firmId,
  id,
  version,
  action,
}: {
  firmId: string;
  id: string;
  version: number;
  action: "issue" | "void";
}) {
  return (
    <FormDialog
      trigger={action === "issue" ? "Issue invoice" : "Void invoice"}
      title={action === "issue" ? "Issue this invoice?" : "Void this invoice?"}
      description={
        action === "issue"
          ? "This assigns the next invoice number and freezes the seller, buyer, tax and line details. Payments can then be recorded."
          : "The invoice and its history are retained. Reverse payments before voiding."
      }
      submit={action === "issue" ? "Issue invoice" : "Void invoice"}
      onSubmit={async (form) => {
        await mutate(`/api/firm/${firmId}/billing/${id}/status`, {
          action,
          version,
          reason: form.get("reason"),
        });
      }}
    >
      {action === "void" ? (
        <label className="op-field">
          Reason
          <Textarea name="reason" required maxLength={500} />
        </label>
      ) : (
        <p className="op-hint">
          Check client and firm billing addresses and tax details before
          issuing.
        </p>
      )}
    </FormDialog>
  );
}
export function PaymentForm({
  firmId,
  id,
  version,
  today,
  balance,
}: {
  firmId: string;
  id: string;
  version: number;
  today: string;
  balance: number;
}) {
  return (
    <FormDialog
      trigger="Record payment"
      title="Record a received payment"
      description={`Outstanding: ${money(balance)}. This records money received outside Qudio; it does not charge a bank account.`}
      onSubmit={async (form, requestId) => {
        await mutate(`/api/firm/${firmId}/billing/${id}/payments`, {
          ...formValues(form),
          requestId,
          version,
        });
      }}
    >
      <div className="op-form-grid">
        <label className="op-field">
          Amount received (INR)
          <Input name="amount" required inputMode="decimal" />
        </label>
        <label className="op-field">
          Received on
          <Input
            type="date"
            name="paidOn"
            defaultValue={today}
            max={today}
            required
          />
        </label>
        <SelectField
          name="method"
          label="Method"
          value="bank"
          options={{
            bank: "Bank transfer",
            upi: "UPI",
            cash: "Cash",
            cheque: "Cheque",
            other: "Other",
          }}
        />
        <label className="op-field">
          Reference
          <Input name="reference" maxLength={150} />
        </label>
        <label className="op-field op-wide">
          Notes
          <Textarea name="notes" maxLength={1000} />
        </label>
      </div>
    </FormDialog>
  );
}
export function ReversePaymentForm({
  firmId,
  id,
  paymentId,
  version,
}: {
  firmId: string;
  id: string;
  paymentId: string;
  version: number;
}) {
  return (
    <FormDialog
      trigger="Reverse payment"
      title="Reverse this payment record?"
      description="The original payment remains in history. Reversal increases the invoice's outstanding balance."
      onSubmit={async (form) => {
        await mutate(
          `/api/firm/${firmId}/billing/${id}/payments/${paymentId}/reverse`,
          { reason: form.get("reason"), version },
        );
      }}
    >
      <label className="op-field">
        Reversal reason
        <Textarea name="reason" required maxLength={500} />
      </label>
    </FormDialog>
  );
}
export function PrintInvoice() {
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      Print / save PDF
    </Button>
  );
}
