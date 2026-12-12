import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { AccountForm } from "@/components/auth/account-form";
import { invitationKind } from "@/server/management/invitations";
export default async function Page() {
  const pending = (await cookies()).get("qudio.pending-invitation")?.value;
  if (!pending || !/^[A-Za-z0-9_-]{43}$/.test(pending))
    redirect("/portal/login");
  if ((await invitationKind(pending)) !== "client")
    redirect(`/invitations/${pending}`);
  return (
    <AuthCard
      title="Create your client password."
      description="Use your invited email address. Verify your email, then sign in to review and accept the invitation."
    >
      <AccountForm mode="register" portal />
    </AuthCard>
  );
}
