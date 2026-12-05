# Qudio Accounts

Practice management for Indian CA firms, built with Next.js, TypeScript, PostgreSQL, Drizzle ORM, and Better Auth.

## Current scope

The public website includes animated product illustrations, feature previews, workflow, billing, client portal, solo/team, and FAQ sections. Preview business records are fictional.

Real registration, email verification, sign-in, sign-out, password recovery, firm creation and mandatory staff MFA are implemented. Accounts, sessions and firm memberships persist in PostgreSQL. Verification and recovery emails reach the local Mailpit inbox. Client records, client email OTP, client invitations and employee invitation screens are the next stages.

Client billing remains essential to the MVP. The current invoice and portal illustrations do not create real invoices, payments, uploads or client records.

## Local development

Use Node.js 22.16 or later and Docker Desktop with Linux containers. On Windows use `npm.cmd` if PowerShell blocks `npm.ps1`.

```powershell
npm.cmd install
npm.cmd run dev:setup
npm.cmd run dev:services
npm.cmd run dev:services:check
npm.cmd run db:migrate
npm.cmd run dev
```

The setup generates private development credentials in ignored `.env.local` and preserves existing values. Qudio's Docker PostgreSQL listens only on `127.0.0.1:5434`, independently of the Windows PostgreSQL installation on port 5433. The application uses non-superuser `qudio_app`. The service check uses direct database and inbox connections and does not need Docker's control pipe.

Open [localhost:3000/register](http://localhost:3000/register) to create an account. Open [localhost:8025](http://localhost:8025) to read its verification email. Follow the email link, then [sign in](http://localhost:3000/login). Captured local emails are not delivered to real email addresses.

After sign-in, `/app` directs accounts without MFA to authenticator enrollment first, then new owners to firm creation. Account security uses its own focused screens, separate from firm/workspace setup. First-time setup shows a QR code immediately after a recent password sign-in, then verifies an authenticator code and lets the user save recovery codes. Existing MFA users see only the authenticator-code challenge after their password. Existing firm members skip firm creation. Scan the QR code with your authenticator app, save the recovery codes and confirm a six-digit code. Later staff sign-ins require the authenticator code or one unused recovery code. Both owners and employees must pass MFA before entering a firm.

The firm workspace now opens a dashboard with a persistent sidebar, mobile navigation, page search (Ctrl/Cmd+K), account controls, and real firm/team/activity data. Owners and admins can edit firm name and practice type in Settings. Team lists support search, role filtering and pagination; employees see only their own membership. Every workspace page checks current membership and MFA. Initial firm creation is atomic and idempotent; retrying does not create another firm or restore revoked access. `/app` also supports choosing among existing firm memberships. Client management is live: create/edit profiles, search and filter a paginated directory, manage contacts and a primary contact, assign employee viewers, review activity, and archive/restore records. Engagements, work, documents, compliance and billing have explicitly marked upcoming module pages. They do not create records or show invented amounts. Employee invitations and role changes are not implemented yet.

Use `/onboarding/security` to generate new recovery codes or replace an authenticator after a recent MFA sign-in (within 10 minutes). Replacement signs out other sessions and must finish in the browser that started it. Keep that browser open until confirmation. If it is lost during replacement, account recovery requires a support process that must be defined before production launch. Password reset revokes sessions and preserves the MFA requirement.

```powershell
npm.cmd run dev:services:status
npm.cmd run dev:services:stop
```

Stopping services preserves the database volume. Keep `.env.local` with that volume: its database passwords are applied on the volume's first initialization. Do not delete the environment file to troubleshoot an existing database login. A custom existing `DATABASE_URL` is preserved; the local service check specifically verifies the Docker database.

## Verification

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
# With the local app and services running:
npm.cmd run test:auth
# Wait one minute before the next suite: local requests share rate limits.
npm.cmd run test:firm-security
# Wait another minute before the next authentication-backed suite.
npm.cmd run test:clients
```

The authentication integration test uses uniquely named `example.test` accounts in the local `qudio_development` database. It verifies real mail delivery, verification, generic duplicate/recovery responses, password hashing, trusted origins/redirects, session cookies, access guards, logout, reset-token reuse rejection, session revocation and persisted rate limits. It removes its own account and captured messages afterwards. Local authentication requests share a rate-limit bucket; wait one minute between repeated full integration runs or after deliberately exceeding limits.

The firm/security suite verifies concurrent onboarding, forged ownership/MFA fields, authenticator enrollment, encrypted secrets, pending challenges, older sessions, mandatory employee MFA, cross-firm denial, immediate membership revocation, single-use recovery codes, authenticator replacement and password reset with MFA. It also checks dashboard/module rendering, persisted firm edits, owner-only settings changes and team visibility across firms. It removes only its own uniquely named fixtures. Staff are inserted directly as test fixtures; employee invitation UI is still pending.

## Database migrations

Review schema changes and generate version-controlled SQL with `npm.cmd run db:generate`. Review that SQL before `npm.cmd run db:migrate`. The migration command is deliberately restricted to the local `qudio_development` database; production migrations need a separately reviewed deployment process. The authentication and firm/security migrations have been applied locally during implementation.

Auth table definitions were generated from Better Auth 1.7.29 metadata. A test compares the generated schema against the installed library. Upgrading authentication packages or adding plugins requires schema review and a new migration. Optional relations-v2 declarations are not used with stable Drizzle 0.45.4.

## Runtime and deployment

This is now a server-capable Next.js application, not a static export. Use `npm.cmd run build` and `npm.cmd start` on an appropriate Node.js host. The old `out/` directory is not deployable application output. `.openai/hosting.json` retains the prior Site identity only; its obsolete static-output configuration has been removed. Node-compatible application hosting is not configured yet.

Production auth requires HTTPS, a production email provider, a trusted proxy-overwritten `AUTH_CLIENT_IP_HEADER`, and blocked direct origin access. Configure the settings in `.env.example` through the deployment's secret store. Never reuse local database/auth credentials or expose Mailpit in production. Firm access enforces MFA and live membership checks. Client access must wait for its separate grants and invitation flow.

Auth emails use Next.js `after` for response-independent delivery. Durable mail retries, delivery monitoring and production session/IP configuration must be verified before launch. Password reset revokes all database sessions; session cookie caching is disabled. Authentication email URLs, passwords and tokens are not printed by application code; sensitive Next.js development request paths are excluded from request logs.

See [the phased implementation plan](docs/AUTH_IMPLEMENTATION_PLAN.md) for the remaining firm and client access work. No authentication dependency or hosting provider should be upgraded or changed silently.

## Client management

Owners and admins can manage clients and contacts. Employees see only explicitly assigned clients, with read-only access. Changing assignments or removing a firm membership revokes subsequent access; restoring a membership does not recreate removed assignments. Every API and page checks firm access and MFA. Composite database foreign keys prevent cross-firm contact and assignment links.

Profiles collect business/individual type, name, optional PAN/GSTIN, general email/phone and address. Identifier checks validate format only. Creating a contact does not create a user or grant portal access. The contacts screen supports up to 100 contacts and one primary contact; removing the primary promotes the oldest remaining contact. Owners/admins can assign up to 50 employee viewers, using a searchable paginated employee picker.

Archive preserves the profile, contacts and history and makes the client read-only until restored. Updates use versions to reject stale edits; client creation uses a per-firm request ID to prevent retry duplicates. Client writes are bounded to 100 successful requests per account per minute. Current client tabs include working Overview, Contacts & Access and Activity; operational tabs remain marked as upcoming. Client/employee invitations are a separate next milestone.

Migration `0004_client_management` adds the client, contact, assignment and activity tables. The client integration suite checks real CRUD, retries, pagination, primary-contact races, stale edits, assignment revocation, archive/restore, server-rendered pages and database-level tenant constraints. It creates uniquely named local test accounts and removes only its own fixtures. Never run fixture scripts against production.
