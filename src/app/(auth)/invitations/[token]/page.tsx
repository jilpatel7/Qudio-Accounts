import type { Metadata } from "next";
import { headers } from "next/headers";
import { getAuth } from "@/server/auth";
import {
  invitationReview,
  invitationKind,
} from "@/server/management/invitations";
import { accountSecurity, AccessError } from "@/server/access";
import {
  InvitationEntry,
  LeaveInvitation,
} from "@/components/management/actions";
export const metadata: Metadata = {
  title: "Your invitation | Qudio Accounts",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    return (
      <main className="auth-card">
        <h1>Invitation unavailable</h1>
      </main>
    );
  const h = await headers(),
    account = await getAuth().api.getSession({ headers: h });
  const guestKind = !account ? await invitationKind(token) : null;
  let record,
    secured = false,
    error = "";
  if (!account && !guestKind)
    error =
      "This invitation has expired or is no longer available. Ask your firm for a new invitation.";
  if (account) {
    try {
      const result = await invitationReview(h, token);
      record = result.record;
      secured = (await accountSecurity(result.account)).sessionVerified;
    } catch (e) {
      if (e instanceof AccessError) error = e.message;
      else throw e;
    }
  }
  return (
    <main
      className="auth-card"
      style={{ maxWidth: 620, margin: "80px auto", padding: 32 }}
    >
      <h1>{record ? `Join ${record.firmName}` : "You're invited to Qudio."}</h1>
      <p>
        {error ||
          (!account
            ? "Sign in or create an account using the email address that received this invitation."
            : record?.kind === "staff"
              ? "Join the firm with your verified account. Two-factor authentication is optional."
              : "This invitation grants access to one client business. It does not make you a staff member.")}
      </p>
      {record && <p>Invitation: {record.state}</p>}
      {!error && (!record || record.state === "pending") && (
        <InvitationEntry
          token={token}
          authenticated={!!account}
          staff={record?.kind === "staff" || guestKind === "staff"}
          secured={secured}
        />
      )}
      <p>
        <LeaveInvitation />
      </p>
    </main>
  );
}
