"use client";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import "./sign-out-button.css";

export function SignOutButton({
  destination = "/login",
  menuItem = false,
}: {
  destination?: string;
  menuItem?: boolean;
}) {
  const router = useRouter();
  const dialogId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("Couldn’t sign out. Please try again.");
        return;
      }
      router.replace(destination);
      router.refresh();
    } catch {
      setError("Couldn’t connect. Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  const triggerButton = (
    <button
        ref={trigger}
        className="button button-dark auth-submit"
        type="button"
        disabled={busy}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        Sign out
    </button>
  );
  return (
    <>
      {menuItem ? (
        <DropdownMenuItem asChild onSelect={(event) => event.preventDefault()}>
          {triggerButton}
        </DropdownMenuItem>
      ) : triggerButton}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (submitting.current) return;
          setOpen(value);
          setError("");
        }}
      >
        <DialogContent
          id={dialogId}
          className="signout-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogTitle>Sign out of Qudio Accounts?</DialogTitle>
          <DialogDescription>
            You can sign back in whenever you need to return to your workspace.
          </DialogDescription>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <div className="signout-dialog-actions">
            <button
              ref={cancel}
              className="button"
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              className="button button-dark"
              type="button"
              disabled={busy}
              onClick={signOut}
            >
              {busy ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
