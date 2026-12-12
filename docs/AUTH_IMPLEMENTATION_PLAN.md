# Firm and client access implementation

## Objective

Deliver this first real product journey:

Firm owner registers → verifies email → completes MFA setup → creates a firm → adds a client → invites its contact → the contact signs in → the contact sees only authorized client records.

Accounts represent people. Firm memberships represent staff access. Client-contact grants represent access to specific client businesses. A client contact does not become a staff member by accepting a client invitation. Billing remains an essential MVP module after the access foundation.

## Delivery and review sequence

| Step | Deliverable                             | Acceptance criteria                                                                                                                                                 | Status                                                                    |
| ---- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1    | Local development foundation            | Isolated PostgreSQL and local email inbox; private generated settings; repeatable setup; verified application database login                                        | Complete: services verified directly over localhost                       |
| 2    | Authentication foundation               | Better Auth + Drizzle + PostgreSQL; reviewed migrations; email/password registration, verification, login, logout, recovery; delivered email visible in local inbox | Implemented and verified with live HTTP/database/email integration checks |
| 3    | Firm onboarding and staff security      | Verified owner creates a firm; owner membership created atomically; MFA enrollment and recovery; protected workspace entry                                          | Complete locally: 14 firm/MFA/dashboard integration checks passed         |
| 4    | Client invitations and access           | Create client/contact; send, resend, revoke, expire and accept invitations; email OTP; scoped portal entry                                                          | CA invitations/grants implemented; client OTP/portal pending              |
| 5    | Staff invitations and account switching | Owner invites employees; membership permissions; choose between authorized firm/client contexts                                                                     | Staff invitations, roles and removal implemented locally                 |
| 6    | Release verification                    | Cross-firm isolation, recovery, invitation races, revoked permissions, email failures, responsive and accessibility checks                                          | Pending completed journeys                                                |

Each step should be demonstrated before expanding the product. A form or mock session is not proof that authentication works. A live account journey requires successful persistence, email delivery, and server-side authorization.

## Confirmed local infrastructure

- Windows PostgreSQL 17.4 already exists on port 5433. It requires a password and is not used or changed by this setup.
- Per the user's preference, Qudio uses its own Docker PostgreSQL service, exposed only at `127.0.0.1:5434`.
- Qudio stores development data in the named `qudio-local_qudio_postgres` volume.
- A bootstrap administrator initializes the database. The application connects as `qudio_app`, without superuser, role creation, database creation, replication, or RLS-bypass privileges.
- Mailpit captures local SMTP mail on port 1025. Its development inbox is at `http://localhost:8025`. These local messages are not delivered to real clients.
- `npm run dev:setup` generates independent database credentials and an auth secret in `.env.local`. Existing nonempty settings are preserved. The file must remain untracked and should not be deleted while retaining the database volume.
- `npm run dev:services:stop` preserves the database volume. There is deliberately no automatic reset/delete command.

## Proposed implementation choices

- Better Auth with its PostgreSQL/Drizzle integration; use supported stable versions and commit the package-manager-generated lockfile.
- Email/password for firm registration and sign-in. Require email verification and MFA before operational client data can be accessed.
- Email OTP for invited client contacts. An account that also has staff access cannot use the client sign-in path to bypass required staff verification.
- Use established authentication, password hashing, session, OTP and recovery implementations. Do not implement password/session cryptography ourselves.
- Use the organization's membership/invitation capabilities for staff. Implement client invitations and client access as separate application-domain relationships.
- Session cookies must be HTTP-only, secure in production, and configured for same-site requests. Sessions establish identity; authorization is evaluated against current database permissions on every request.
- Authentication secret, cookies, and API handlers remain server-side. No tokens, credentials, verification URLs, or OTPs in application logs or public preview data.
- Use PostgreSQL-backed rate limiting where supported; avoid per-process-only production limits across multiple instances. Validate provider/version support before selecting the exact configuration.

## Data model boundaries

Better Auth owns its user, account, session, verification, and plugin tables. Generate the exact schema from the selected version; do not guess or hand-edit its internal columns.

Application-owned records:

| Entity               | Boundary                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------- |
| Firm profile         | Maps to one staff organization; stores practice details                                   |
| Client               | Belongs to one firm; is independent of any login account                                  |
| Client contact       | A named contact and email associated with a business                                      |
| Client access grant  | Links a verified user to a particular firm's client record; records active/revoked state  |
| Client invitation    | Firm, client, invited email, inviter, token hash, expiry, accepted/revoked timestamps     |
| Security/audit event | Invitation and access changes with actor, firm, target and time; no credentials or tokens |

Use composite foreign keys/constraints where appropriate to prevent linking records across firms. Enforce uniqueness of active access grants and normalize invitation email matching consistently with the authentication library.

## Journeys and routes

Proposed routes, to be introduced when the associated backend works:

- `/register`: owner account creation; collecting firm details is a later onboarding step.
- `/login`: shared sign-in entry; the method or a role selector cannot grant access.
- `/verify-email`, `/forgot-password`, `/reset-password`: authentication-library flows with generic responses and bounded token lifetimes.
- `/onboarding/firm`: verified account creates its firm and owner membership in a transaction, with retry/idempotency protection.
- `/onboarding/security`: MFA enrollment and recovery codes.
- `/app`: server resolves the user's authorized destination.
- `/select-workspace`: multiple authorized firm/client contexts; selection is revalidated on the server.
- `/firm/[firmId]`: protected staff workspace.
- `/portal/[clientId]`: protected client context; access depends on firm/client grants and shared record visibility.
- `/invitations/[token]`: invitation review and acceptance after sign-in and verified email matching. Opening a link alone does not accept it.
- `/api/auth/[...all]`: authentication library handler.

Anonymous users go to sign-in. Verified users without access go to explicit onboarding or an invitation screen. Never automatically create a firm when a client accepts an invitation.

## Invitation rules

- High-entropy, single-use tokens; store only token hashes. Default proposed lifetime: 48 hours, validated server-side.
- Bind the invitation to its firm, client business and verified email. Do not permit access just because a user knows the link.
- Resending invalidates the previous pending token. Revocation takes effect immediately.
- Accept in a transaction: re-check pending state and expiry, match verified email, create a unique grant, and mark accepted. Concurrent acceptance cannot create duplicate grants.
- The same person can represent several businesses. Several contacts can represent one business.
- Sending and acceptance should produce audit events. Failed mail delivery must be visible to the inviter and safely retryable; email failure must not silently activate access.
- Internal staff notes and private workflow states are never exposed through client endpoints.

## Required checks before calling access complete

1. Owner registration, verification mail, sign-in, sign-out, recovery, and session revocation work against the real database.
2. Workspace creation does not duplicate firms or memberships under retries.
3. MFA is enforced on the server for staff operations regardless of sign-in method or a direct API request.
4. Invitations fail safely for wrong emails, expired/revoked tokens, repeated acceptance and concurrent requests.
5. A client cannot read another client's records or internal notes by changing IDs.
6. A staff member cannot cross firms by changing a route, header, query value, or active-workspace selection.
7. Removed memberships and revoked client grants deny subsequent requests, including requests from existing sessions.
8. No document or invoice access is introduced without the same resource authorization checks.
9. Auth endpoints reject untrusted redirects/origins, apply rate limits, and do not reveal account existence through recovery responses.
10. Verify browser/mobile interaction and keyboard access in addition to build and type checks.

## Runtime and deployment decision

The app now uses server-capable Next.js. Static export and mandatory trailing slashes were removed to support live sessions and Better Auth endpoints. The public homepage remains prerenderable. `/app` resolves verified accounts to mandatory MFA, firm onboarding, an authorized firm, or a chooser for existing memberships. The firm dashboard exposes its real firm profile, membership counts and firm activity. Team lists are scoped by role and firm, and only owners/admins may edit firm settings. Client records, contacts and assigned staff visibility are now implemented; portal access and invitations are still pending.

`.openai/hosting.json` retains only the prior Site identity; its stale static `out` declaration was removed. A Node-compatible application host, or a separately validated Workers-compatible architecture, must be selected before deployment. Standard Node.js PostgreSQL and SMTP connections are not a static Site deployment. Do not publish stale `out/` files or use development credentials in production.

Production authentication currently requires HTTPS, a configured production SMTP provider, and an explicitly configured client-IP header overwritten by a trusted proxy. The origin must be protected against direct access that could spoof that header. Local development instead overwrites a private header and uses one local per-path rate-limit bucket. Staff firm access now checks MFA and live membership. Client access must not ship before its separate grant and invitation checks are implemented.

The generated auth schema matches Better Auth 1.7.29. Its table definitions were generated from that installed package's metadata; unsupported optional relations-v2 declarations were omitted for stable Drizzle 0.45.4, with joins left disabled. Drizzle Kit's API generated the initial migration because its CLI's tsx Windows-user lookup failed in this agent environment. The SQL and snapshot were reviewed before application. A schema consistency test compares generated columns against the installed library metadata.

Authentication email is scheduled with Next.js `after` so SMTP delivery does not lengthen account-existence responses. Failures are logged with a sanitized generic message and users can request another email. Durable delivery/retry monitoring remains part of production preparation; this is not a durable background queue.

## Current environment limits

Docker Desktop control is denied to this agent session, but the user started the services and installed the dependencies from their terminal. Direct application-role database and Mailpit checks now pass. Package downloads remain restricted here, but all currently required authentication dependencies are installed. Firm onboarding and mandatory owner/employee MFA are implemented. The next coding step is client records and invitations, followed by the separate client email OTP entry flow.

## References

- [Better Auth installation](https://better-auth.com/docs/installation)
- [Better Auth Next.js integration](https://better-auth.com/docs/integrations/next)
- [Better Auth organization support](https://better-auth.com/docs/plugins/organization)
- [Better Auth Drizzle adapter](https://better-auth.com/docs/adapters/drizzle)
- [Drizzle PostgreSQL support](https://orm.drizzle.team/docs/get-started-postgresql)
- [Docker Compose readiness](https://docs.docker.com/compose/how-tos/startup-order/)
- [Mailpit Docker setup](https://mailpit.axllent.org/docs/install/docker/)

## Implemented firm and MFA boundaries

- Accounts without MFA enter authenticator setup before firm creation, including existing members whose accounts predate MFA. Security enrollment and verification use focused security screens, separate from firm setup; completed onboarding is skipped on later sign-ins. Both the firm setup page and its creation API require MFA.
- Firm creation uses a database transaction and per-user lock: organization, owner membership, practice profile and audit event are created together. The first-firm endpoint returns the existing firm on retries and never restores a revoked membership.
- Workspace requests check the current membership and a private, versioned MFA proof stored on that specific session. Active-workspace cookies or submitted IDs cannot grant membership. Removed memberships deny access immediately.
- Authenticator changes require a recent MFA-verified session plus the library's password confirmation. Initial QR preparation instead requires a private password-verification timestamp recorded by successful password sign-in within 10 minutes. The same recent-password check applies when confirming initial enrollment; arbitrary client sessions cannot enroll staff MFA. QR preparation is transactional, rate limited, and idempotent for an unverified factor; it never returns an enrolled seed. Older password-only sessions must start a fresh sign-in challenge. The library handles authenticator verification, encrypted secrets, single-use recovery codes and account-level challenge lockout.
- Authenticator replacement rotates the enrollment version and revokes other sessions. Only the authorized setup browser may complete a previously established account's replacement. A password reset cannot remove or bypass MFA. Define support recovery for a lost setup browser before launch.
- Better Auth organization endpoints are blocked at its canonical request hook; firm operations use reviewed application endpoints. Private MFA fields reject caller input and are omitted from public session responses.
- Staff invitations and client accounts are separate remaining work. Client contacts will use email OTP; that flow is not implemented in this milestone and must never satisfy a staff MFA requirement.
- HTTP/database/email integration is verified locally. Mobile/browser interaction and production hosting, mail delivery, backup and recovery procedures still need validation before launch.

## Local verification for the firm/MFA milestone

- Six unit checks pass, including schema consistency with the installed authentication library.
- Eleven authentication integration scenarios pass, covering registration, real verification email, login, logout, origins/redirects, password recovery and persisted rate limits.
- Fourteen firm/MFA/dashboard integration scenarios pass against PostgreSQL and Mailpit, including actual server-rendered setup/workspace routes, recent verification for security management, recovery code regeneration, replacement session rotation and password reset with MFA retained.
- TypeScript checks and the optimized Next.js production build pass. Reapplying reviewed local migrations succeeds without changing existing records.
- Public asset scanning found no generated local database/auth secrets. Internal MFA authorization headers are checked for absence on integration responses.
- Interactive mobile/browser verification and production recovery/hosting preparation remain release checks; this milestone is locally implemented and verified, not deployed.

Security enrollment now uses `/api/security/enrollment` with Better Auth's cryptographic random generation, encryption and OTP helpers; Better Auth remains responsible for code verification, challenge sessions, lockout and single-use recovery. The legacy enable endpoint is blocked. The QR, code confirmation and recovery-code screens precede the separate firm setup page. Existing MFA users see the challenge immediately after password sign-in; existing firms skip workspace creation. Pending QR requests can be retried without changing the secret. Database migration 0003 adds only a private nullable password-verification timestamp to sessions; pre-migration sessions must sign in again before initial enrollment.

## CA dashboard foundation

The former firm overview is replaced at `/firm/[firmId]` by the responsive dashboard and shared navigation. The agreed Clients, Engagements, Work & Tasks, Documents, Compliance Calendar, Billing & Collections, Team and Settings entries have working routes. Unbuilt operational modules are labeled Coming soon and do not fabricate records or financial metrics.

The current dashboard reads real membership and invitation counts and firm-created/firm-updated audit events. Navigation search finds pages rather than pretending to search operational records. Team supports server-side name/email search, role filters and 20-row pagination; ordinary employees see only their own membership. Owners/admins can update firm name and practice type, with live permission revalidation and an audit event only when values change. Firm logos and staff/client invitation operations are still pending. Every page rechecks authorization; the shared layout is not the sole guard.

The expanded integration suite verifies dashboard and module routes, settings persistence/idempotency, role restrictions, cross-firm page/API denial and member directory visibility. Interactive browser/mobile QA remains a release validation item; server rendering, type checks and builds are checked locally.

## Client records: CA-side milestone

The CA-first delivery order is confirmed. The client directory, profile editing, contacts, primary-contact management, staff assignment, activity and archive/restore are implemented. Directory search/type/status filters and 20-row pagination use current database records. Clients remain separate from users, engagements and login accounts.

Owners/admins manage records; ordinary employees are read-only viewers of explicitly assigned clients. Both read scopes and transactional writes recheck live permissions. Composite tenant foreign keys, serialized primary-contact updates, optimistic versions and idempotent creation protect integrity. Archiving preserves history and prevents changes until restored. Contacts do not grant portal access.

Migration 0004 adds only application-domain tables. Client invitation sending/acceptance, email OTP, employee invitation operations, engagements, documents and billing remain future work. The ten client integration scenarios exercise full local HTTP/database/email journeys and clean up only their own fixtures; identifier input validation is covered by five additional unit cases.


## Current CA completion status

The later [CA completion plan](CA_COMPLETION_PLAN.md) supersedes the earlier milestone notes above. Staff and client invitations, grant acceptance/revocation, staff role/removal controls, private logos, billing preferences, operational record search, compliance, billing/collections, CSV import, recurring work and staff reminders are implemented locally. Client portal/email-OTP UX and release readiness remain separate phases. Invitations survive login/MFA through a pending-destination cookie; that cookie never grants access, and acceptance always rechecks identity and current authority.


## Client portal authentication follow-up

The client portal now reuses Better Auth email/password signup, verification, login and password recovery. The user selected password creation through invitations instead of the earlier email-OTP proposal. /portal/login is the returning-client entry point; accepted live grants authorize portal pages independently of staff memberships. Client-only accounts skip staff MFA/firm onboarding, while staff workspace entry retains mandatory MFA. See [the portal implementation plan](CLIENT_PORTAL_IMPLEMENTATION_PLAN.md) for the current flow and validation; earlier pending-milestone notes are historical.
