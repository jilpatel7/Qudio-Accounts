"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Mail, Pencil, Plus, Star, Trash2, UsersRound, X } from "lucide-react";
import { initials } from "@/components/workspace/modules";
type Contact = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  designation: string | null;
  isPrimary: boolean;
  version: number;
};
export function ContactManager({
  firmId,
  clientId,
  contacts,
  canEdit,
}: {
  firmId: string;
  clientId: string;
  contacts: Contact[];
  canEdit: boolean;
}) {
  const router = useRouter(),
    dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Contact | null>(null),
    [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const endpoint = `/api/firm/${firmId}/clients/${clientId}/contacts`;
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);
  function edit(contact: Contact | null) {
    setError("");
    setEditing(contact);
    setOpen(true);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `${endpoint}${editing ? `/${editing.id}` : ""}`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.get("name"),
            email: form.get("email"),
            phone: form.get("phone"),
            designation: form.get("designation"),
            isPrimary: editing?.isPrimary || form.has("isPrimary"),
            ...(editing ? { version: editing.version } : {}),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not save this contact.");
        return;
      }
      dialog.current?.close();
      router.refresh();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(contact: Contact) {
    if (busy || !window.confirm(`Remove ${contact.name} from this client?`))
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${endpoint}/${contact.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: contact.version }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not remove this contact.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ws-panel">
      <div className="ws-panel-heading">
        <div>
          <h2>
            Client contacts{" "}
            <span className="ws-count-label">{contacts.length}</span>
          </h2>
          <p>The people you work with at this client.</p>
        </div>
        {canEdit && contacts.length < 100 && (
          <button
            className="ws-button ws-button-primary"
            type="button"
            onClick={() => edit(null)}
            disabled={busy}
          >
            <Plus size={16} />
            Add contact
          </button>
        )}
      </div>
      {!contacts.length ? (
        <div className="cl-empty">
          <UsersRound size={33} />
          <h3>No contacts yet</h3>
          <p>
            {canEdit
              ? "Add a contact so the right person is always easy to find."
              : "Client contacts will appear here when added by an owner or admin."}
          </p>
        </div>
      ) : (
        <div className="cl-contacts-list">
          {contacts.map((contact) => (
            <article className="cl-contact" key={contact.id}>
              <span className="ws-avatar">{initials(contact.name)}</span>
              <div className="cl-contact-body">
                <div>
                  <h3>{contact.name}</h3>
                  {contact.isPrimary && (
                    <span className="ws-badge ws-badge-green">
                      <Star size={12} />
                      Primary
                    </span>
                  )}
                </div>
                {contact.designation && <p>{contact.designation}</p>}
                <a href={`mailto:${encodeURIComponent(contact.email)}`}>
                  <Mail size={14} />
                  {contact.email}
                </a>
                {contact.phone && (
                  <span className="cl-contact-phone">{contact.phone}</span>
                )}
              </div>
              {canEdit && (
                <div className="cl-contact-actions">
                  <button
                    className="ws-icon-button"
                    type="button"
                    aria-label={`Edit ${contact.name}`}
                    onClick={() => edit(contact)}
                    disabled={busy}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="ws-icon-button cl-danger"
                    type="button"
                    aria-label={`Remove ${contact.name}`}
                    onClick={() => void remove(contact)}
                    disabled={busy}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {error && !open && (
        <p className="ws-form-error cl-inline-error" role="alert">
          {error}
        </p>
      )}
      <dialog
        ref={dialog}
        className="cl-dialog"
        aria-labelledby="contact-dialog-title"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget && !busy)
            dialog.current?.close();
        }}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <div className="cl-dialog-heading">
          <div>
            <h2 id="contact-dialog-title">
              {editing ? "Edit contact" : "Add a contact"}
            </h2>
            <p>Contact details do not grant portal access.</p>
          </div>
          <button
            className="ws-icon-button"
            type="button"
            aria-label="Close contact form"
            onClick={() => dialog.current?.close()}
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        <form
          key={editing?.id ?? "new"}
          className="cl-contact-form"
          method="post"
          onSubmit={save}
          aria-busy={busy}
        >
          <div className="ws-field">
            <label htmlFor="contact-name">Full name</label>
            <input
              id="contact-name"
              name="name"
              defaultValue={editing?.name}
              maxLength={100}
              required
              autoComplete="name"
            />
          </div>
          <div className="ws-field">
            <label htmlFor="contact-email">Email</label>
            <input
              id="contact-email"
              name="email"
              type="email"
              defaultValue={editing?.email}
              maxLength={254}
              required
              autoComplete="email"
            />
          </div>
          <div className="cl-form-grid">
            <div className="ws-field">
              <label htmlFor="contact-phone">Phone</label>
              <input
                id="contact-phone"
                name="phone"
                type="tel"
                defaultValue={editing?.phone ?? ""}
                maxLength={25}
                autoComplete="tel"
              />
            </div>
            <div className="ws-field">
              <label htmlFor="contact-designation">Designation</label>
              <input
                id="contact-designation"
                name="designation"
                defaultValue={editing?.designation ?? ""}
                maxLength={80}
                placeholder="e.g. Finance manager"
              />
            </div>
          </div>
          <label className="cl-checkbox">
            <input
              key={editing?.id ?? "new"}
              type="checkbox"
              name="isPrimary"
              defaultChecked={editing?.isPrimary ?? contacts.length === 0}
              disabled={editing?.isPrimary}
            />
            Make this the primary contact
          </label>
          {editing?.isPrimary && (
            <p className="cl-helper">
              To change the primary contact, select another contact and mark it
              as primary.
            </p>
          )}
          {error && (
            <p className="ws-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="cl-form-footer">
            <button
              className="ws-button ws-button-white"
              type="button"
              onClick={() => dialog.current?.close()}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              className="ws-button ws-button-primary"
              type="submit"
              disabled={busy}
            >
              {busy ? "Saving..." : "Save contact"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
