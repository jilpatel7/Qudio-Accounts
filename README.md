# Qudio Accounts

Practice management for Indian CA firms, built with Next.js, TypeScript, PostgreSQL, Drizzle ORM, and Better Auth.

## Current scope

The public website includes animated product illustrations, feature previews, workflow, billing, client portal, solo/team, and FAQ sections. Its hero uses a small, silent looping video with a still-image fallback; other decorative backgrounds use stills. Preview business records are fictional. See [homepage media](docs/HOMEPAGE_MEDIA.md) for asset generation and playback behavior.

Real registration, email verification, sign-in, sign-out, password recovery, firm creation and mandatory staff MFA are implemented. Accounts, sessions and firm memberships persist in PostgreSQL. Verification and recovery emails reach the local Mailpit inbox. Client management, engagements, work and private document handling are implemented on the CA side. Staff/client invitations and CA operations are implemented. The client portal now uses invitation-based password setup and email/password sign-in; client-only users do not need staff MFA.

The authenticated workspace stores real client, operations, invoice and payment records. The client portal exposes explicitly shared content. Public product illustrations continue to use fictional records.

## First-visit guidance

First-time firm and client-portal users can take a skippable Driver.js walkthrough. It explains each available sidebar option or portal tab individually. **Help** in the header provides tour replay, current-panel explanations and a panel guide. On mobile, sidebar tour steps temporarily show the navigation rail.

Overview pages include a getting-started checklist. Manager progress follows actual firm, client, engagement and work records; employee and client checklists track explored panels. Tour choices and checklist visibility are stored per user and experience in PostgreSQL, so they persist across devices. Dismissed checklists can be restored from Help.

Apply migration `0010_user_onboarding` with `npm.cmd run db:migrate`. Run `npm.cmd run test:onboarding` with local services and the app running to check persistence, identity isolation, mutation validation and revoked access. See [the onboarding plan](docs/USER_ONBOARDING_PLAN.md).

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

The firm workspace now opens a dashboard with a persistent sidebar, mobile navigation, global record search (Ctrl/Cmd+K), account controls, and real firm/team/activity data. Owners and admins can edit firm name and practice type in Settings. Team lists support search, role filtering and pagination; employees see only their own membership. Every workspace page checks current membership and MFA. Initial firm creation is atomic and idempotent; retrying does not create another firm or restore revoked access. `/app` also supports choosing among existing firm memberships. Client management is live: create/edit profiles, search and filter a paginated directory, manage contacts and a primary contact, assign employee viewers, review activity, and archive/restore records. Engagements, work, documents, compliance, billing, staff invitations and role management are implemented with persistent records. The client portal provides explicitly published client-facing content.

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

The firm/security suite verifies concurrent onboarding, forged ownership/MFA fields, authenticator enrollment, encrypted secrets, pending challenges, older sessions, mandatory employee MFA, cross-firm denial, immediate membership revocation, single-use recovery codes, authenticator replacement and password reset with MFA. It also checks dashboard/module rendering, persisted firm edits, owner-only settings changes and team visibility across firms. It removes only its own uniquely named fixtures. This earlier suite inserts staff directly as fixtures; staff invitation UI is now implemented and covered by the management suite.

## Database migrations

Review schema changes and generate version-controlled SQL with `npm.cmd run db:generate`. Review that SQL before `npm.cmd run db:migrate`. The migration command is deliberately restricted to the local `qudio_development` database; production migrations need a separately reviewed deployment process. The authentication and firm/security migrations have been applied locally during implementation.

Auth table definitions were generated from Better Auth 1.7.29 metadata. A test compares the generated schema against the installed library. Upgrading authentication packages or adding plugins requires schema review and a new migration. Optional relations-v2 declarations are not used with stable Drizzle 0.45.4.

## Runtime and deployment

For a disposable AWS testing environment, see [the Lightsail deployment guide](docs/AWS_TEST_DEPLOYMENT.md). It includes a Docker image, private PostgreSQL, a worker and HTTPS proxy. Scheduled backups/snapshots are intentionally omitted for this test setup. Cloud provisioning and live verification must still be completed.

This is now a server-capable Next.js application, not a static export. Use `npm.cmd run build` and `npm.cmd start` on an appropriate Node.js host. The old `out/` directory is not deployable application output. `.openai/hosting.json` retains the prior Site identity only; its obsolete static-output configuration has been removed. A Docker-based AWS Lightsail test deployment is configured; production hosting remains separate.

Production auth requires HTTPS, a production email provider, a trusted proxy-overwritten `AUTH_CLIENT_IP_HEADER`, and blocked direct origin access. Configure the settings in `.env.example` through the deployment's secret store. Never reuse local database/auth credentials or expose Mailpit in production. Firm access enforces MFA and live membership checks. Client portal access uses separate accepted grants and rechecks active contact/business access on every request.

Auth emails use Next.js `after` for response-independent delivery. Durable mail retries, delivery monitoring and production session/IP configuration must be verified before launch. Password reset revokes all database sessions; session cookie caching is disabled. Authentication email URLs, passwords and tokens are not printed by application code; sensitive Next.js development request paths are excluded from request logs.

See [the phased implementation plan](docs/AUTH_IMPLEMENTATION_PLAN.md) for the remaining firm and client access work. No authentication dependency or hosting provider should be upgraded or changed silently.

## Client management

Owners and admins can manage clients and contacts. Employees see only explicitly assigned clients, with read-only access. Changing assignments or removing a firm membership revokes subsequent access; restoring a membership does not recreate removed assignments. Every API and page checks firm access and MFA. Composite database foreign keys prevent cross-firm contact and assignment links.

Profiles collect business/individual type, name, optional PAN/GSTIN, general email/phone and address. Identifier checks validate format only. Creating a contact does not create a user or grant portal access. The contacts screen supports up to 100 contacts and one primary contact; removing the primary promotes the oldest remaining contact. Owners/admins can assign up to 50 employee viewers, using a searchable paginated employee picker.

Archive preserves the profile, contacts and history and makes the client read-only until restored. Updates use versions to reject stale edits; client creation uses a per-firm request ID to prevent retry duplicates. Client writes are bounded to 100 successful requests per account per minute. Client tabs include Overview, Engagements, Work & Tasks, Documents, Contacts & Access and Activity. Compliance, billing, staff invitations and client-contact access are also implemented. Accepted client contacts can enter the password-based portal.

Migration `0004_client_management` adds the client, contact, assignment and activity tables. The client integration suite checks real CRUD, retries, pagination, primary-contact races, stale edits, assignment revocation, archive/restore, server-rendered pages and database-level tenant constraints. It creates uniquely named local test accounts and removes only its own fixtures. Never run fixture scripts against production.


## Engagements, work and documents

The [implementation plan](docs/OPERATIONS_IMPLEMENTATION_PLAN.md) defines the connected CA-side workflow. Migration `0005_operations_documents` adds tenant-scoped engagements, work items, document requests, logical files, immutable versions, upload reservations and activity events.

Owners/admins create services and period-specific work, assign staff and optional reviewers, set internal targets separately from statutory dates, and pause/close/reopen engagements. Employees need current firm membership, explicit client access and an assignee/reviewer relationship to access work and files. Assignees prepare/submit; reviewers or managers accept files and complete work. Archived clients preserve history and prohibit changes.

Document requests remain open until a reviewer explicitly closes them. Closing requires the minimum accepted latest files and no unresolved pending/replacement files. Required open requests block work completion. Files support review notes, replacement versions, historical downloads and work deliverables. File bytes are private in S3-compatible storage; PostgreSQL holds metadata. All downloads recheck live authorization and use attachment/no-store headers.

Local storage uses SeaweedFS pinned to `4.56`, exposing only `127.0.0.1:9000`. Setup generates ignored root/setup credentials and bucket-scoped application credentials; the application uses only the latter. Restart services after filling an older `.env.local` so the identity file is mounted. The S3 API port is not a browser inbox or administration console.

```powershell
npm.cmd run dev:services
npm.cmd run dev:storage:setup
npm.cmd run db:migrate
npm.cmd run dev
```

Uploads accept PDF, PNG/JPEG/WebP, UTF-8 TXT/CSV and DOCX/XLSX, up to 20 MiB. Checks include filename, extension and byte signature; they do not certify a file as safe. Failed publication queues object cleanup; `npm.cmd run dev:storage:cleanup` retries up to 50 unpublished uploads, including pending reservations older than one hour. Repeat for a backlog, or scope it with `npm.cmd run dev:storage:cleanup -- --firm FIRM_ID`. Published versions are excluded.

Cadence records the service frequency. Recurring rules and reminders are available through the separate worker; manually maintained compliance dates, invitations, billing and explicit portal sharing are implemented. Automatic statutory calendar rules remain excluded. Production launch requires malware quarantine/scanning, storage encryption and backup/restore verification, a retention policy, a scheduled cleanup/reconciliation worker and reviewed production configuration.

Run `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run test:operations` (with the app and Docker services running), and `npm.cmd run build`. The operations suite uses actual PostgreSQL and private object storage, covers tenant/employee restrictions, stale/concurrent edits, versions/review/completion, pagination, cleanup and page rendering, then removes only its own fixtures. Run authentication integration suites sequentially, with at least a minute between them, to respect local authentication rate limits.


## Complete CA workspace

See [the CA completion plan](docs/CA_COMPLETION_PLAN.md) for the delivered scope and acceptance checks. Owners/admins can manage staff invitations/roles/removal and client-contact invitations/grants. Invitations use verified-email acceptance, expiring hashed tokens and queued encrypted email payloads; staff still need MFA. Client-facing access is implemented using invitation-based password creation, email verification and email/password sign-in.

Compliance has month/list views, manually maintained filing deadlines, filing/acknowledgement status, and linked work. Billing has professional-fee drafts, explicit tax inputs, serialized invoice issuance with immutable seller/buyer snapshots, printable invoices, manual receipts/reversals and collections ageing. Settings includes billing identity, a private firm logo, timezone/reminder preferences and bounded CSV client import with preview/confirmation. Global header search shows permission-scoped records directly in its dialog, with debounced queries and automatic pagination as you scroll; there is no separate search page. Reports provide scoped CSV exports. Run `npm.cmd run test:search` for focused local search API checks.

Recurring work and reminders use persisted PostgreSQL state and a separate worker. After `npm.cmd run db:migrate`, run `npm.cmd run worker` in another terminal alongside `npm.cmd run dev`. Use `npm.cmd run worker:once` for one bounded processing cycle. The worker is required to process queued invitations and reminders; the UI distinguishes pending, sent, failed and cancelled deliveries. Mailpit at [localhost:8025](http://localhost:8025) remains the local inbox. Existing clients are not automatically emailed: email reminders default off.

Run `npm.cmd run test:management` and `npm.cmd run test:ca` with local services and the app running. These suites create only uniquely named fixtures, use real local mail/storage, and remove their own records. Leave at least a minute between live authentication suites. Migrations 0006-0008 add access/queue, compliance/billing/settings/recurrence and import-batch tracking without resetting existing data.

Release-readiness work and production provider setup remain excluded. The client portal is implemented as described below. Payment processing, statutory submission, credit/debit notes, and automatic tax-rule determination are not implemented.


## Client portal

The [client portal plan](docs/CLIENT_PORTAL_IMPLEMENTATION_PLAN.md) records the implemented scope and validation. Client contacts follow their invitation, create a password using the invited email, verify their email, sign in, then explicitly accept access. Existing accounts keep their current password. Returning clients enter at /portal/login; password recovery uses the existing account recovery flow. Client-only users skip staff MFA/firm setup. Mixed staff/client accounts can select a context, and staff entry still requires MFA.

Clients can switch authorized businesses, view published work and dates, answer shared document requests, upload files/replacements, download authorized exact file versions, view/print issued invoices and recorded payment balances, and read portal updates. Each active contact grant has the same business-wide visibility, including published invoices. Online payment processing and chat are not included.

Owners/admins publish or withdraw content from work, document-request, exact-file-version and issued-invoice detail screens. Public titles, descriptions/feedback and dates are separate from staff notes. Existing records and new recurring work start private. Client uploads are visible only while their request is shared; staff-added files require explicit version release. Review status comes from the existing CA review workflow, and internal review reasons are never automatically shared. Removing a contact or changing its email revokes its grants and pending invitations. Archiving a client suspends portal access.

Migration 0009 adds publications, client notifications/preferences and upload-source tracking without resetting data. Run npm.cmd run db:migrate before starting the application and worker. The existing npm.cmd run worker processes invitations, opt-in client updates and daily deduplicated due reminders, with access/state checks before email delivery. Client email preferences start disabled; each contact can enable updates/reminders for their own business access.

Run npm.cmd run test:portal with local services and the app running. npm.cmd run test:portal:browser additionally uses installed Chrome/Edge in headless mode to exercise real login, mobile/desktop layout, uploads, keyboard focus and printable invoices. Test browser profiles use temporary directories; screenshots are written under ignored .next/. Run authentication-backed suites sequentially, leaving at least a minute between suites. These checks do not replace comprehensive accessibility/device or production release certification.
