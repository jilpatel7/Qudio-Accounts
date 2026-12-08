import Link from "next/link";
import { pageAccount } from "@/server/page-access";
export default async function Page() {
  await pageAccount();
  return (
    <main
      className="auth-card"
      style={{ maxWidth: 620, margin: "80px auto", padding: 32 }}
    >
      <h1>Your client access is ready.</h1>
      <p>
        The firm has linked your verified account to the invited business. The
        client portal will be available in the client-side milestone.
      </p>
      <Link href="/">Back to Qudio Accounts</Link>
    </main>
  );
}
