import Link from "next/link";
import { QudioMark } from "@/components/brand";
import { Check } from "lucide-react";

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <main className="auth-screen">
      <aside className="auth-story">
        <Link href="/" className="auth-brand">
          <QudioMark />
          Qudio Accounts
        </Link>
        <div>
          <span className="auth-eyebrow">YOUR PRACTICE, CONNECTED</span>
          <h2>
            Less chasing.
            <br />
            More room for
            <br />
            your practice.
          </h2>
          <p>A shared home for the people, work, and details that matter.</p>
          <ul>
            <li>
              <Check size={18} />
              Built for solo CAs and growing firms
            </li>
            <li>
              <Check size={18} />
              One account, access by invitation
            </li>
            <li>
              <Check size={18} />
              Your firm and client contexts, connected
            </li>
          </ul>
        </div>
        <span className="auth-story-footer">
          Thoughtfully built for Indian CA practices.
        </span>
      </aside>
      <section className="auth-panel">
        <Link href="/" className="auth-mobile-brand">
          <QudioMark />
          Qudio Accounts
        </Link>
        <div className="auth-card">
          <Link href="/" className="auth-back">
            Back to website
          </Link>
          <h1>{title}</h1>
          <p className="auth-description">{description}</p>
          <noscript>
            <p className="auth-error">
              Enable JavaScript in your browser to use secure sign-in and
              account recovery.
            </p>
          </noscript>
          {children}
        </div>
        <span className="auth-footer">
          Qudio Accounts · A clearer way to run your practice.
        </span>
      </section>
    </main>
  );
}
