import type { Metadata } from "next";
import Link from "next/link";
import {
  ChevronDown,
  ContactRound,
  Search,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { MemberForm } from "@/components/management/actions";
import { InvitationList } from "@/components/management/invitation-list";
import { firmTeam } from "@/server/dashboard";
import { displayRole, initials } from "@/components/workspace/modules";
export const metadata: Metadata = { title: "Team | Qudio Accounts" };
export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ firmId: string }>;
  searchParams: Promise<{
    q?: string | string[];
    role?: string | string[];
    page?: string;
    invitationPage?: string;
  }>;
}) {
  const { firmId } = await params;
  const data = await firmTeam(firmId, await searchParams);
  const base = `/firm/${firmId}/team`;
  const pageLink = (page: number) =>
    `${base}?${new URLSearchParams({ q: data.query, role: data.role, page: String(page) })}`;
  const joined = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: data.workspace.timeZone,
  });
  return (
    <>
      <div className="ws-page-heading">
        <div>
          <span className="ws-eyebrow">YOUR PEOPLE</span>
          <h1>Better, together.</h1>
          <p>
            {data.canManage
              ? "The people who have access to your firm workspace."
              : "Your membership in this firm workspace."}
          </p>
        </div>
        <span className="ws-heading-icon">
          <ContactRound size={27} strokeWidth={1.5} />
        </span>
      </div>
      <section className="ws-panel">
        <div className="ws-panel-heading">
          <div>
            <h2>
              {data.canManage ? "Team members" : "Your membership"}{" "}
              <span className="ws-count-label">{data.total}</span>
            </h2>
            <p>Current memberships, checked against your firm.</p>
          </div>
          <span className="ws-badge ws-badge-green">
            <ShieldCheck size={13} />
            MFA required
          </span>
        </div>
        <form className="ws-table-toolbar" method="get" action={base}>
          <div className="ws-table-search">
            <Search size={17} />
            <label className="ws-visually-hidden" htmlFor="team-search">
              Search team members
            </label>
            <input
              id="team-search"
              name="q"
              placeholder="Search by name or email"
              defaultValue={data.query}
              maxLength={80}
            />
          </div>
          <div className="ws-select">
            <label className="ws-visually-hidden" htmlFor="team-role">
              Filter by role
            </label>
            <select id="team-role" name="role" defaultValue={data.role}>
              <option value="">All roles</option>
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="member">Employee</option>
            </select>
            <ChevronDown size={15} />
          </div>
          <button className="ws-button ws-button-white" type="submit">
            Apply
          </button>
          {(data.query || data.role) && (
            <Link className="ws-clear-filter" href={base}>
              Clear
            </Link>
          )}
        </form>
        <div className="ws-table-wrap">
          <table className="ws-table">
            <caption className="ws-visually-hidden">
              Current firm members
            </caption>
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
                <th scope="col">Access</th>
                {data.canManage && <th scope="col">Manage</th>}
              </tr>
            </thead>
            <tbody>
              {data.members.map((person) => (
                <tr key={person.id}>
                  <td>
                    <div className="ws-table-person">
                      <span className="ws-avatar">{initials(person.name)}</span>
                      <span>
                        <strong>
                          {person.name}
                          {person.userId === data.account.user.id && (
                            <small className="ws-you">You</small>
                          )}
                        </strong>
                        <small>{person.email}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`ws-role-badge ${person.role === "owner" ? "is-owner" : ""}`}
                    >
                      {displayRole(person.role)}
                    </span>
                  </td>
                  <td className="ws-table-date">
                    {joined.format(person.joined)}
                  </td>
                  <td>
                    <span className="ws-access-status">
                      <span />
                      Active
                    </span>
                  </td>
                  {data.canManage && (
                    <td>
                      {person.role !== "owner" &&
                        person.userId !== data.account.user.id &&
                        (data.workspace.role === "owner" ||
                          person.role === "member") && (
                          <MemberForm
                            firmId={firmId}
                            id={person.id}
                            name={person.name}
                            role={person.role}
                            owner={data.workspace.role === "owner"}
                          />
                        )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!data.members.length && (
            <div className="ws-table-empty">
              <Search size={26} />
              <h3>No matching members</h3>
              <p>Try a different name or clear your filters.</p>
              <Link href={base} className="ws-button ws-button-subtle">
                Clear filters
              </Link>
            </div>
          )}
        </div>
        <div className="ws-table-footer">
          <span>
            {data.total
              ? `${(data.page - 1) * 20 + 1}-${Math.min(data.page * 20, data.total)} of ${data.total} members`
              : "No members match your filters"}
          </span>
          <div>
            {data.page > 1 && (
              <Link href={pageLink(data.page - 1)}>Previous</Link>
            )}
            <span>
              Page {data.page} of {data.pages}
            </span>
            {data.page < data.pages && (
              <Link href={pageLink(data.page + 1)}>Next</Link>
            )}
          </div>
        </div>
      </section>
      <div className="ws-inline-note">
        <UsersRound size={22} />
        <div>
          <strong>Room for your team to grow.</strong>
          <p>
            Employee invitations and role management are coming next. Your
            current membership list is live.
          </p>
        </div>
      </div>
      {data.canManage && (
        <div className="op-section-heading">
          <h2>Invite your team</h2>
        </div>
      )}
      {data.canManage && (
        <InvitationList
          firmId={firmId}
          base={base}
          page={(await searchParams).invitationPage}
        />
      )}
    </>
  );
}
