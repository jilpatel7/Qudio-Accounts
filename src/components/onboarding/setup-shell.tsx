import Link from "next/link";
import { Check, ShieldCheck, ArrowUpRight, Building2 } from "lucide-react";
import { QudioMark } from "@/components/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import "./setup.css";

export function SetupShell({
  title,
  description,
  email,
  step,
  children,
}: {
  title: string;
  description: string;
  email: string;
  step: "firm" | "workspace";
  children: React.ReactNode;
}) {
  const choosing = step === "workspace";
  return (
    <div className="setup-screen">
      <header className="setup-header">
        <Link href="/" className="setup-brand">
          <QudioMark />
          Qudio Accounts
        </Link>
        <div className="setup-account">
          <span>
            Signed in as <strong>{email}</strong>
          </span>
          <div className="setup-signout">
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="setup-main">
        <aside className="setup-guide">
          <span className="setup-eyebrow">YOUR PRACTICE STARTS HERE</span>
          <h1>
            {choosing ? "Your firms, connected." : "A space of your own."}
          </h1>
          <p>
            {choosing
              ? "Choose the practice you want to work with today."
              : "Your account is ready and protected. Now give your practice a home in Qudio."}
          </p>
          <div className="setup-help">
            <Building2 size={24} />
            <p>
              {choosing
                ? "Every workspace has its own members and access permissions."
                : "Name your firm and choose how you work. You only need to do this once."}
            </p>
          </div>
          <Link href="/" className="setup-website">
            Visit the website <ArrowUpRight size={15} />
          </Link>
        </aside>
        <section className="setup-content" aria-labelledby="setup-title">
          <div className="setup-confirmation">
            <Check size={16} />
            <span>Sign-in complete</span>
            <ShieldCheck size={16} />
            <span>Account protected</span>
          </div>
          <div className="setup-card">
            <span className="setup-card-label">
              {choosing ? "CHOOSE A WORKSPACE" : "FIRM SETUP"}
            </span>
            <h2 id="setup-title">{title}</h2>
            <p className="setup-description">{description}</p>
            <noscript>
              <p className="auth-error">
                Enable JavaScript to complete firm setup securely.
              </p>
            </noscript>
            {children}
          </div>
          <p className="setup-footnote">
            Your firm details are saved when you create the workspace.
          </p>
        </section>
      </main>
    </div>
  );
}
