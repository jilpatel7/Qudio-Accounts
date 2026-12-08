import { ClientInputError, objectInput } from "./client-validation";
import { operationDate, operationText } from "./operations";
export const taxModes = { none: "No tax", intra: "CGST + SGST", inter: "IGST" };
export type InvoiceLine = {
  description: string;
  sac: string | null;
  quantity: string;
  rate: string;
  discountRate: string;
  taxRate: string;
  quantityMilli: number;
  ratePaise: number;
  subtotal: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};
export function decimalUnits(
  value: unknown,
  label: string,
  places = 2,
  max = 100000000000,
) {
  if (
    typeof value !== "string" ||
    !new RegExp(`^\\d{1,12}(?:\\.\\d{1,${places}})?$`).test(value.trim())
  )
    throw new ClientInputError(
      `${label} must be a positive decimal with at most ${places} decimal places.`,
    );
  const [whole, fraction = ""] = value.trim().split("."),
    units = Number(
      BigInt(whole) * BigInt(10) ** BigInt(places) +
        BigInt(fraction.padEnd(places, "0")),
    );
  if (!Number.isSafeInteger(units) || units > max)
    throw new ClientInputError(`${label} is too large.`);
  return units;
}
const round = (numerator: bigint, denominator: bigint) =>
  Number((numerator + denominator / BigInt(2)) / denominator);
export function invoiceProfile(input: unknown) {
  const d = objectInput(input),
    taxMode = String(d.taxMode ?? "none");
  if (!Object.hasOwn(taxModes, taxMode))
    throw new ClientInputError("Choose a tax treatment.");
  if (!Array.isArray(d.lines) || !d.lines.length || d.lines.length > 50)
    throw new ClientInputError("Add between 1 and 50 invoice lines.");
  const lines: InvoiceLine[] = d.lines.map((value) => {
    const row = objectInput(value),
      description = operationText(
        row.description,
        "Line description",
        300,
        true,
      )!,
      sac = operationText(row.sac, "SAC", 8),
      quantity = String(row.quantity ?? "1"),
      rate = String(row.rate ?? "0"),
      discountRate = String(row.discountRate ?? "0"),
      taxRate = String(row.taxRate ?? "0"),
      quantityMilli = decimalUnits(quantity, "Quantity", 3, 1000000000),
      ratePaise = decimalUnits(rate, "Rate"),
      discountBps = decimalUnits(discountRate, "Discount percentage", 2, 10000),
      taxBps = decimalUnits(taxRate, "Tax percentage", 2, 10000);
    if (!quantityMilli)
      throw new ClientInputError("Quantity must be greater than zero.");
    if (sac && !/^\d{4,8}$/.test(sac))
      throw new ClientInputError("SAC must contain 4 to 8 digits.");
    if (taxMode === "none" && taxBps)
      throw new ClientInputError(
        "Set tax rates to zero when no tax is selected.",
      );
    const subtotal = round(
        BigInt(quantityMilli) * BigInt(ratePaise),
        BigInt(1000),
      ),
      discount = round(BigInt(subtotal) * BigInt(discountBps), BigInt(10000)),
      taxable = subtotal - discount,
      cgst =
        taxMode === "intra"
          ? round(BigInt(taxable) * BigInt(taxBps), BigInt(20000))
          : 0,
      sgst = cgst,
      igst =
        taxMode === "inter"
          ? round(BigInt(taxable) * BigInt(taxBps), BigInt(10000))
          : 0,
      total = taxable + cgst + sgst + igst;
    if (subtotal > 100000000000)
      throw new ClientInputError(
        "Line subtotal exceeds the supported invoice limit.",
      );
    return {
      description,
      sac,
      quantity,
      rate,
      discountRate,
      taxRate,
      quantityMilli,
      ratePaise,
      subtotal,
      discount,
      taxable,
      cgst,
      sgst,
      igst,
      total,
    };
  });
  const sum = (
      key: "subtotal" | "discount" | "cgst" | "sgst" | "igst" | "total",
    ) => lines.reduce((a, l) => a + l[key], 0),
    total = sum("total");
  if (total > 100000000000 || sum("subtotal") > 100000000000)
    throw new ClientInputError("Invoice total exceeds the supported limit.");
  const issuedOn = operationDate(d.issuedOn, "Invoice date", true)!,
    dueDate = operationDate(d.dueDate, "Payment due date", true)!;
  if (dueDate < issuedOn)
    throw new ClientInputError(
      "Payment due date cannot precede the invoice date.",
    );
  const placeOfSupply = operationText(d.placeOfSupply, "Place of supply", 100);
  if (taxMode !== "none" && !placeOfSupply)
    throw new ClientInputError(
      "Enter the place of supply for a taxed invoice.",
    );
  return {
    lines,
    taxMode,
    issuedOn,
    dueDate,
    placeOfSupply,
    notes: operationText(d.notes, "Invoice notes", 2000, false, true),
    subtotal: sum("subtotal"),
    discount: sum("discount"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    total,
  };
}
export function money(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);
}
export function invoiceNumber(prefix: string, date: string, sequence: number) {
  const year =
    Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);
  if (
    !/^[A-Z0-9]{1,4}$/.test(prefix) ||
    !Number.isInteger(sequence) ||
    sequence < 1 ||
    sequence > 999999
  )
    throw new ClientInputError(
      "Invoice numbering needs a valid prefix and a sequence below 1,000,000.",
    );
  return `${prefix}/${String(year).slice(-2)}${String(year + 1).slice(-2)}/${String(sequence).padStart(6, "0")}`;
}
