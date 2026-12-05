import Link from "next/link";
import { ShieldCheck, LockKeyhole } from "lucide-react";
import { QudioMark } from "@/components/brand";
import { SignOutButton } from "./sign-out-button";
import "./security.css";

export function SecurityShell({
  title,
  description,
  email,
  children,
}: {
  title: string;
  description: string;
  email?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="security-screen">
      <header className="security-header">
        <Link href="/" className="security-brand">
          <QudioMark />
          Qudio Accounts
        </Link>
        {email ? (
          <div className="security-account">
            <span>{email}</span>
            <SignOutButton />
          </div>
        ) : (
          <Link className="security-back" href="/login">
            Back to sign in
          </Link>
        )}
      </header>
      <main className="security-main">
        <span className="security-symbol">
          <ShieldCheck size={29} strokeWidth={1.6} />
        </span>
        <span className="security-eyebrow">ACCOUNT SECURITY</span>
        <h1>{title}</h1>
        <p className="security-description">{description}</p>
        <div className="security-card">
          <noscript>
            <p className="auth-error">
              Enable JavaScript to complete security verification.
            </p>
          </noscript>
          {children}
        </div>
        <p className="security-footer">
          <LockKeyhole size={13} />
          Keep your authenticator and recovery codes private.
        </p>
      </main>
    </div>
  );
}
