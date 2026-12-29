"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";
import {
  FormDialog,
  mutate,
  formValues,
} from "@/components/operations/form-dialog";
import { SelectField } from "@/components/operations/fields";
export function ManagementAction({
  endpoint,
  payload,
  label,
  method = "POST",
}: {
  endpoint: string;
  payload: Record<string, unknown>;
  label: string;
  method?: string;
}) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="op-inline-action">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await mutate(endpoint, payload, method);
            router.refresh();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not connect.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving..." : label}
      </Button>
      {error && (
        <p className="op-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function InviteForm({
  firmId,
  clientId,
  contacts,
}: {
  firmId: string;
  clientId?: string;
  contacts?: { email: string; name: string }[];
}) {
  return (
    <FormDialog
      title={
        clientId ? "Invite a client contact" : "Invite someone to your firm"
      }
      trigger={clientId ? "Invite contact" : "Invite employee"}
      description={
        clientId
          ? "Only this client business is included. Client access stays separate from staff membership."
          : "The invited person verifies their email before joining your team. Two-factor authentication is optional."
      }
      submit="Queue invitation"
      onSubmit={async (form) => {
        await mutate(`/api/firm/${firmId}/invitations`, {
          ...formValues(form),
          kind: clientId ? "client" : "staff",
          clientId,
        });
      }}
    >
      <div className="op-form-grid">
        {clientId ? (
          <div className="op-wide">
            <SelectField
              name="email"
              label="Client contact"
              value={contacts?.[0]?.email ?? ""}
              options={Object.fromEntries(
                (contacts ?? []).map((c) => [
                  c.email,
                  `${c.name} / ${c.email}`,
                ]),
              )}
            />
          </div>
        ) : (
          <>
            <label className="op-field op-wide">
              Work email
              <Input name="email" type="email" required maxLength={254} />
            </label>
            <SelectField
              name="role"
              label="Role"
              value="member"
              options={{
                member: "Employee",
                admin: "Administrator (owner permission required)",
              }}
            />
          </>
        )}
        <p className="op-hint op-wide">
          Invitations expire after 48 hours. Delivery is processed by the
          notification worker; the list shows its actual delivery status.
        </p>
      </div>
    </FormDialog>
  );
}
export function MemberForm({
  firmId,
  id,
  name,
  role,
  owner,
}: {
  firmId: string;
  id: string;
  name: string;
  role: string;
  owner: boolean;
}) {
  return (
    <div className="op-action-row">
      {owner && (
        <FormDialog
          trigger="Edit role"
          title={`Change ${name}'s role`}
          description="Administrators can manage clients and staff. Employees only access assigned records."
          onSubmit={async (form) => {
            await mutate(
              `/api/firm/${firmId}/team/${id}`,
              { action: "role", expectedRole: role, role: form.get("role") },
              "PATCH",
            );
          }}
        >
          <SelectField
            name="role"
            label="Role"
            value={role}
            options={{ member: "Employee", admin: "Administrator" }}
          />
        </FormDialog>
      )}
      <FormDialog
        trigger="Remove staff"
        title={`Remove ${name}?`}
        description="This immediately removes firm and assigned-client access and clears work ownership. Existing history is kept. A new invitation is needed to rejoin."
        submit="Remove access"
        onSubmit={async () => {
          await mutate(
            `/api/firm/${firmId}/team/${id}`,
            { action: "remove", expectedRole: role },
            "PATCH",
          );
        }}
      >
        <p className="op-hint">
          Review and reassign their open work after removal.
        </p>
      </FormDialog>
    </div>
  );
}
export function InvitationEntry({
  token,
  authenticated,
  staff,
  secured,
}: {
  token: string;
  authenticated: boolean;
  staff: boolean;
  secured: boolean;
}) {
  const router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function continueTo(destination: string) {
    setBusy(true);
    setError("");
    try {
      await mutate("/api/invitations/context", { token });
      router.push(destination);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not continue.");
      setBusy(false);
    }
  }
  return (
    <div className="op-action-row">
      {!authenticated ? (
        <>
          <Button
            disabled={busy}
            onClick={() => continueTo(staff ? "/login" : "/portal/login")}
          >
            Sign in to review
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => continueTo(staff ? "/register" : "/portal/register")}
          >
            {staff ? "Create an account" : "Create your password"}
          </Button>
        </>
      ) : staff && !secured ? (
        <Button
          disabled={busy}
          onClick={() => continueTo("/onboarding/security")}
        >
          Secure account to join
        </Button>
      ) : (
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const result = await mutate("/api/invitations/accept", { token });
              router.replace(
                result.kind === "staff"
                  ? `/firm/${result.firmId}`
                  : `/portal/${result.firmId}/${result.clientId}`,
              );
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not accept.");
              setBusy(false);
            }
          }}
        >
          Accept invitation
        </Button>
      )}
      {error && (
        <p className="op-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function LeaveInvitation() {
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await mutate("/api/invitations/context", { action: "clear" });
        router.replace("/app");
        router.refresh();
      }}
    >
      Open your account
    </Button>
  );
}
