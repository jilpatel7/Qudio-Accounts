"use client";
import { useRef, useState, type ReactNode, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/controls";
class MutationFailure extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}
export async function mutate(endpoint: string, body: unknown, method = "POST") {
  const multipart = body instanceof FormData;
  const response = await fetch(endpoint, {
    method,
    headers: multipart ? undefined : { "Content-Type": "application/json" },
    body: multipart ? body : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok)
    throw new MutationFailure(
      typeof result.error === "string"
        ? result.error
        : "Could not save. Please try again.",
      result.code,
    );
  return result;
}
export function FormDialog({
  title,
  description,
  trigger,
  submit = "Save",
  children,
  onSubmit,
}: {
  title: string;
  description: string;
  trigger: string;
  submit?: string;
  children: ReactNode;
  onSubmit: (form: FormData, requestId: string) => Promise<string | void>;
}) {
  const router = useRouter(),
    nonce = useRef<string | null>(null);
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    nonce.current ??= crypto.randomUUID();
    setBusy(true);
    setError("");
    try {
      const destination = await onSubmit(form, nonce.current);
      setOpen(false);
      nonce.current = null;
      if (destination) router.push(destination);
      router.refresh();
    } catch (error) {
      if (
        error instanceof MutationFailure &&
        ["STORAGE_UNAVAILABLE", "UPLOAD_EXPIRED", "UPLOAD_KEY_USED"].includes(
          error.code ?? "",
        )
      )
        nonce.current = null;
      setError(
        error instanceof Error
          ? error.message
          : "Could not connect. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value);
          setError("");
          if (!value) nonce.current = null;
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={
            trigger.startsWith("Edit") || trigger.startsWith("Review")
              ? "secondary"
              : "primary"
          }
        >
          {trigger.startsWith("New") && <Plus size={16} />}
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent
        onPointerDownOutside={(event) => {
          if (busy) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <div className="op-dialog-heading">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </div>
        <form onSubmit={save} className="op-form" aria-busy={busy}>
          <fieldset disabled={busy}>{children}</fieldset>
          {error && (
            <p role="alert" className="op-error">
              {error}
            </p>
          )}
          <div className="op-form-footer">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setError("");
                nonce.current = null;
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <LoaderCircle size={16} className="op-spinner" />}
              {busy ? "Saving..." : submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export const formValues = (form: FormData) =>
  Object.fromEntries(form.entries());
