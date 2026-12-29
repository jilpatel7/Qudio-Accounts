import { ClientImport } from "@/components/management/client-import";
import { headers } from "next/headers";
import { preferences } from "@/server/settings";
import { PreferencesForm } from "@/components/management/preferences-form";
import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Check, Clock3, ShieldCheck } from "lucide-react";
import { firmPageContext } from "@/server/page-access";
import { FirmSettingsForm } from "@/components/workspace/firm-settings-form";
import { displayRole, initials } from "@/components/workspace/modules";
export const metadata: Metadata = { title: "Firm settings | Qudio Accounts" };
export default async function SettingsPage({
  params,
}: {
  params: Promise<{ firmId: string }>;
}) {
  const { firmId } = await params;
  const { workspace, account } = await firmPageContext(firmId);
  const twoFactorEnabled = account.user.twoFactorEnabled === true;
  const canManage = ["owner", "admin"].includes(workspace.role);
  return (
    <>
      <div className="ws-page-heading">
        <div>
          <span className="ws-eyebrow">MAKE IT YOURS</span>
          <h1>Firm settings</h1>
          <p>A few details that make this workspace your own.</p>
        </div>
        <span className="ws-badge ws-badge-green">
          <Check size={14} />
          {displayRole(workspace.role)} access
        </span>
      </div>
      <div className="ws-settings-sections">
        <div className="ws-settings-grid">
          <section className="ws-panel">
            <div className="ws-panel-heading">
              <div>
                <h2>Practice details</h2>
                <p>How your firm appears across Qudio.</p>
              </div>
              <Building2 size={21} />
            </div>
            <div className="ws-settings-identity">
              <span className="ws-firm-avatar">{initials(workspace.name)}</span>
              <div>
                <strong>{workspace.name}</strong>
                <small>Firm workspace</small>
              </div>
            </div>
            {canManage ? (
              <FirmSettingsForm
                firmId={firmId}
                name={workspace.name}
                practiceType={workspace.practiceType}
              />
            ) : (
              <div className="ws-readonly-details">
                <dl>
                  <div>
                    <dt>Firm name</dt>
                    <dd>{workspace.name}</dd>
                  </div>
                  <div>
                    <dt>Practice type</dt>
                    <dd>
                      {workspace.practiceType === "solo"
                        ? "Solo practice"
                        : "Team practice"}
                    </dd>
                  </div>
                </dl>
                <p>Only an owner or admin can change firm details.</p>
              </div>
            )}
          </section>
          <aside className="ws-settings-aside">
            <section className="ws-panel ws-settings-security">
              <div className="ws-security-heading">
                <span
                  className={`ws-toolkit-icon ${twoFactorEnabled ? "ws-tone-green" : "ws-tone-amber"}`}
                >
                  <ShieldCheck size={22} />
                </span>
                <span
                  className={`ws-security-status ${twoFactorEnabled ? "ws-tone-green" : "ws-tone-amber"}`}
                >
                  {twoFactorEnabled ? <Check size={13} /> : <Clock3 size={13} />}
                  {twoFactorEnabled ? "Completed" : "Pending"}
                </span>
              </div>
              <div className="ws-security-description">
                <h2>Two-factor authentication</h2>
                <p>
                  {twoFactorEnabled
                    ? "Your authenticator is enabled for sign-in."
                    : "Add an extra layer of protection to your account."}
                </p>
              </div>
              {!twoFactorEnabled && (
                <div className="ws-security-actions">
                  <Link
                    className="ws-button ws-button-primary"
                    href="/onboarding/security"
                  >
                    <ShieldCheck size={15} />
                    Enable 2FA
                  </Link>
                </div>
              )}
            </section>
            <section className="ws-panel ws-regional-card">
              <h2>Regional preferences</h2>
              <dl>
                <div>
                  <dt>Time zone</dt>
                  <dd>{workspace.timeZone}</dd>
                </div>
                <div>
                  <dt>Currency</dt>
                  <dd>Indian Rupee (INR)</dd>
                </div>
              </dl>
              <p>
                Dates use your firm's time zone. Currency is the default for the
                planned billing module.
              </p>
            </section>
          </aside>
        </div>
        {canManage && <BillingPreferences firmId={firmId} />}
        {canManage && <ClientImport firmId={firmId} />}
      </div>
    </>
  );
}

async function BillingPreferences({ firmId }: { firmId: string }) {
  const data = await preferences(await headers(), firmId);
  return (
    <section className="ws-panel op-card ca-settings-section">
      <div className="op-card-heading">
        <div>
          <h2>Billing, branding & preferences</h2>
          <p className="op-muted">
            {data.preferences.legalName ?? data.workspace.name} /{" "}
            {data.workspace.timeZone}
          </p>
        </div>
        {data.preferences.hasLogo && (
          <img
            className="ca-logo"
            src={`/api/firm/${firmId}/logo?v=${data.preferences.version}`}
            alt={`${data.workspace.name} logo`}
            width={64}
            height={64}
          />
        )}
      </div>
      <p className="op-prose">
        {data.preferences.address ??
          "Add a billing address before issuing invoices."}
      </p>
      <div className="op-action-row">
        <PreferencesForm
          key={data.preferences.version}
          data={{
            preferences: data.preferences,
            workspace: {
              id: data.workspace.id,
              name: data.workspace.name,
              timeZone: data.workspace.timeZone,
            },
          }}
        />
      </div>
    </section>
  );
}
