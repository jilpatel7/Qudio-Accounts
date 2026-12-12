import { AuthCard } from "@/components/auth/auth-card";
import { AccountForm } from "@/components/auth/account-form";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}) {
  const search = await searchParams;
  return (
    <AuthCard
      title="Welcome to your client space."
      description="Sign in with the email address invited by your CA firm."
    >
      <AccountForm mode="login" portal verified={search.verified === "1"} />
    </AuthCard>
  );
}
