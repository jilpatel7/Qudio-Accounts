# Client portal implementation plan

Status: implemented locally; see delivery verification below. The user selected email/password authentication after reviewing the original email-OTP proposal.

## Objective and scope

Give invited client contacts a mobile-friendly workspace to respond to their CA firm, see explicitly shared progress and documents, and view published invoices. Extend the existing application, identity system, private storage and PostgreSQL queue. Preserve all staff MFA and authorization boundaries.

This plan proposes the following first-release defaults. They are implementation decisions to validate during delivery, rather than features already present.

- Invitation-based access with password creation and email/password sign-in; client-only access does not require staff authenticator enrollment.
- One person can access multiple businesses and firms through separate accepted grants; several contacts can access one business.
- Each active contact grant has the same business-wide portal visibility, including published invoices. Per-contact financial permissions are deferred; the CA sharing UI must make this audience clear.
- Existing records remain private. Sharing is explicit, and clients cannot change staff workflow, client profiles, filing records or financial records.
- Document requests, supporting uploads, shared work progress, deliverables, published invoices and portal notifications are included.
- Chat, general-purpose messaging, online payment processing, client self-registration, contact administration, electronic signatures, client approvals and statutory filing are excluded.
- Production hosting/providers, malware scanning and operational release readiness remain separate milestones. Existing file checks are reused without claiming they provide malware scanning.

## Existing foundation and gaps

| Existing implementation | Portal work needed |
| --- | --- |
| `access_invitation` and `client_access_grant`, including verified-email acceptance, resend and revocation | Add client password setup/sign-in and grant-scoped portal guards; retain explicit invitation acceptance |
| Shared Better Auth users/sessions and mandatory staff MFA | Distinguish client identity verification from staff password/MFA proofs; protect mixed staff/client accounts |
| `/app` supports firm memberships after mandatory MFA | Resolve pending invitations, client grants and firm memberships without sending client-only users into staff onboarding |
| Invitation acceptance creates client grants | Replace the client acceptance placeholder with a valid portal destination |
| Private documents, upload reservations, immutable versions, review/completion rules and cleanup | Add portal authorization and sharing policies; current staff upload/download guards cannot simply be called as a client |
| Work, compliance and billing records | Define explicit client-visible projections and publication state; do not expose internal response objects |
| PostgreSQL mail queue, worker, staff reminders and notifications | Add client recipients/events with grant and sharing rechecks; staff membership-based notification scope is insufficient |
| Responsive workspace components and public portal illustration | Build a focused operational portal UI using real data and the existing visual language |

## Client journeys and navigation

1. A CA manager invites an existing contact from a client business. The existing expiring invitation link goes through the email queue.
2. The contact opens the link and creates an account/password with the invited email, verifies their email, then signs in. Existing accounts use their current password.
3. After successful verification, the contact reviews the firm/business invitation and explicitly accepts it. Opening a link or verifying an email does not itself create a grant.
4. One available business opens directly; multiple authorized contexts show a chooser labeled with firm and business names.
5. Overview highlights requests needing action, shared work, new deliverables and outstanding published invoices. Counts use the same visibility rules as their destination lists.
6. The contact opens a published request, uploads supporting files, sees pending review, and supplies replacements when the firm requests them.
7. The CA reviews submissions in the existing workspace. Clients see only deliberately published feedback and public status, while internal notes remain private.
8. The contact downloads shared deliverable versions and views/prints published invoices and payment balances.
9. Revoked access or an archived business denies subsequent portal requests and queued communications. Retain underlying history; show a neutral access-unavailable screen.

Proposed routes, using both tenant and business IDs explicitly:

| Route | Purpose |
| --- | --- |
| `/portal/login` and `/portal/register` | Email/password sign-in and invited password setup |
| `/portal` | Authorized client-business chooser or direct redirect |
| `/portal/[firmId]/[clientId]` | Overview |
| `.../requests` and `.../requests/[requestId]` | Published requests, uploads and review results |
| `.../work` and `.../work/[workId]` | Shared progress and public milestone dates |
| `.../documents` | Client submissions and explicitly shared deliverables |
| `.../billing` and `.../billing/[invoiceId]` | Published invoices, print view and recorded payment balances |
| `.../notifications` | Authorized client event inbox |
| `/api/portal/...` | Separate portal resource contracts; do not broaden staff endpoints |

Keep `/invitations/[token]` and `/app` as shared entry points. A remembered context or return destination is navigation only and must be revalidated server-side. A portal user with no active grants sees access-unavailable guidance, rather than automatic firm creation. Preserve deliberate owner registration/onboarding outside this client path.

## Authentication and account routing

The user selected the familiar invitation -> create password -> email/password login flow. Reuse the installed Better Auth email/password implementation, verification mail, secure cookies, rate limits and password recovery. No email-OTP plugin is added.

- First-time contacts open the invitation, choose Create an account, create a 15-128 character password using the invited email, follow the verification email, then sign in and explicitly accept the invitation. Opening an invitation does not automatically grant access.
- Existing accounts sign in with their existing password; invitation acceptance never replaces an existing password. Forgot password uses the current generic recovery flow and revokes existing sessions on reset.
- Account identity is shared with staff, but client grants never become staff memberships. Client-only users skip staff MFA and firm onboarding. Accounts with an enrolled authenticator retain the existing sign-in challenge.
- Staff destinations continue to enforce per-session MFA. Mixed-role users can select a firm or client context; selecting a context grants no permissions by itself.
- Preserve pending invitation context across signup, verification, sign-in and recovery. Clear it after successful acceptance. Acceptance rechecks verified matching email, token expiry/revocation, contact/client state and inviter authority in a transaction.
- Portal registration is reached through an invitation context; general account registration remains available for firm owners. Neither registration path permits client access without a valid accepted grant.
- Returning users enter at /portal/login. /app resolves current client grants and staff memberships; historical revoked client identities are directed to an unavailable/chooser screen rather than staff setup.
- Reuse trusted origins, generic failed login/recovery responses, password hashing, cookie protections, bounded requests and persistent authentication rate limits. Do not store passwords, session tokens or invitation tokens in browser storage or logs.
- Every page/API/resource checks live permissions; pages are private, dynamic and not indexed.

## Authorization and publication model

Implement `requirePortalAccount`, `requireClientPortalAccess` and resource-specific guards in a dedicated `src/server/portal/` area. Every page, API, count, download and mutation checks the live session, verified identity, active grant, matching firm/client and non-archived business. Recheck writes inside their transaction and after file transfer before publishing metadata.

Client grants remain separate from staff memberships. Changing route IDs, active context, query parameters or submitted actor IDs must never establish authorization. Bind the grant to its intended verified identity/email; email changes require explicit re-invitation or a separately reviewed migration, rather than silently transferring grants. Proposed lifecycle: removing a contact or changing its invited email revokes affected grants and pending invitations atomically; restoring a contact does not restore grants automatically.

| Resource | Client visibility and allowed actions |
| --- | --- |
| Business/firm | Minimal identity, branding and contact details required by the portal; no staff directory or internal configuration |
| Work | Explicitly published title, period, public summary/status and selected dates; no internal notes, assignee/reviewer details, priority or internal targets |
| Document request | Explicitly published request title, client-safe instructions and due date; uploads only while request/work permits them |
| Supporting file | Files submitted through that shared request and any staff-added support explicitly shared with it; contact audience is business-wide, with no unrelated work-file access |
| Deliverable | Explicitly released immutable version; a newer internal version does not silently replace the released version |
| Review feedback | Separate client-facing feedback; existing `reviewReason` values remain private unless deliberately published |
| Compliance | Selected public statutory dates/filing milestones through shared work; no full internal compliance calendar in the first release |
| Invoice | Explicitly published issued invoice and its current payment/void status; drafts, internal collection notes, other clients' balances and payment mutation endpoints remain inaccessible |
| Activity/notification | Allowlisted client events only; never reuse a raw staff audit feed |

Add typed sharing/publication records with tenant constraints, optimistic versions, publishing actor/timestamps and withdrawal state. Use separate client-safe fields where existing fields may contain internal content. Prefer explicit resource relationships over an unconstrained polymorphic resource ID. Validate final schema during phase 1.

- Existing records get no publication by default; no automatic historical disclosure.
- Work, requests, deliverables and invoices each have explicit publication boundaries. Publishing a request can expose only a minimal safe work context; it must not implicitly publish other work content.
- New recurring work starts private. Rules do not inherit sharing without an explicit future configuration.
- Publication/withdrawal requires current owner/admin authority in the CA UI. Staff preparation/review permissions stay as implemented; ordinary employees cannot independently broaden the client audience.
- Withdrawal removes subsequent listing/download access and suppresses pending notifications. Already downloaded files cannot be recalled.
- Invoice issuance and client publication are separate actions. Published voided invoices retain a clear void marker; financial snapshots stay immutable and balances reflect unreversed recorded receipts.
- Portal totals/search/notifications operate only on currently visible resources. Use explicit field selections and portal DTOs so server-rendered payloads cannot leak omitted UI fields.

## Documents and CA-side integration

Reuse bounded file parsing, filename/signature validation, the 20 MiB limit, private storage and cleanup. Extract narrowly scoped shared storage/domain helpers where useful; keep staff and client authorization policies distinct.

- Portal upload targets an authorized published open request. No client-created deliverables, arbitrary work upload, deletion of reviewed history or self-acceptance.
- Reserve uploads with an idempotency key and expected document/version. Concurrent replacement submissions must produce an explicit conflict rather than accidentally superseding one another.
- Check session/grant/publication/client/request/work state before reservation and again before final metadata publication. If revoked, closed or withdrawn mid-upload, do not publish bytes; queue cleanup.
- Record the uploading user and portal source. Feed submissions into the existing CA review queue and completion checks. Uploading alone does not close a request or complete work.
- Show pending, accepted and replacement-required states with deliberately client-facing feedback. Avoid exposing reviewers or internal reasons in API bodies.
- Download handlers revalidate the exact resource and permitted version, serve attachment/no-store headers and hide storage keys. Historical version access is limited to versions explicitly available to the portal; deliverable history never follows staff-only versions automatically.
- CA pages show publication state/audience, submitted-by attribution, safe feedback controls, selected deliverable versions and publication/withdrawal actions. Preview the actual client projection before publishing.

## Delivery phases and acceptance

| Order | Deliverable | Acceptance |
| --- | --- | --- |
| 1 | Access and publication contract | Finalize DTOs, business-wide contact visibility, lifecycle/revocation behavior, sharing schema and lock ordering; review additive migrations with no data reset |
| 2 | Password setup and entry flow | First-time invited contact creates a password, verifies their email, signs in, explicitly accepts and reaches an authorized portal; existing accounts keep their password; staff MFA regression checks pass |
| 3 | Portal shell and CA publication controls | Branding, chooser, responsive navigation, overview/empty states and explicit CA publish/withdraw controls; client-only users never enter firm onboarding |
| 4 | Requests and supporting documents | Full CA publish -> client upload -> CA review -> client replacement/acceptance journey, using actual private storage and cleanup |
| 5 | Shared progress and deliverables | Only safe public work fields and released exact file versions appear; new private work/versions remain hidden; withdrawal takes effect |
| 6 | Client billing | Publish an issued invoice, show immutable invoice/print content and live manual receipt/reversal balances; drafts and financial writes remain inaccessible |
| 7 | Notifications | In-app events for new requests, feedback, deliverables and invoices; bounded opt-in email reminders via the existing worker, with recipient/resource rechecks |
| 8 | End-to-end validation and documentation | Complete real DB/mail/storage journeys, staff regression checks, browser/mobile/keyboard verification, typecheck/build and updated run instructions; report actual results and limits |

Password verification/recovery reuse the existing transactional email flow. Notifications/reminders default off for client email until deliberately enabled; explicit invitation emails remain transactional. Dedupe domain events and recheck live grants, resource publication, verified recipient email and preferences immediately before send. Avoid sensitive record details in email subjects/previews; link back to authenticated pages.

## Verification strategy

Add a focused local portal integration suite using unique fixtures, actual PostgreSQL, Mailpit and private S3-compatible storage. Clean up only its own records; retain existing data/volumes. Run authentication-backed suites sequentially with the existing rate-limit spacing.

Required scenarios:

1. First-time invited and returning contacts; verified identity creation, explicit acceptance, correct redirect and multi-business/multi-firm switching.
2. Wrong address, unknown email, malformed/revoked/expired invitation, rotated invitation link, repeated/concurrent acceptance and removed inviter authority.
3. Password creation, wrong password, unverified email, verification/resend, password recovery/session revocation, rate limiting and duplicate-account behavior through the existing authentication regression suites.
4. Client grants never satisfy staff MFA or membership; mixed-role accounts retain their authenticator challenge and all existing staff journeys still pass.
5. Cross-client/cross-firm ID substitution across pages, JSON payloads, counts, notifications, invoice print and exact file versions; same-business contacts get the documented audience only.
6. Grant revocation, session logout, contact removal/email change, client archive and publication withdrawal deny subsequent requests from existing sessions, including cached-navigation refetches.
7. Staff-only fields and historical records are absent from portal responses/server-rendered payloads; ordinary employees cannot publish; recurring work and new deliverable versions stay private.
8. Actual upload/review/replacement/download, signature and size rejection, retry idempotency, concurrent replacements and revoke/close/withdraw races during upload; orphan cleanup still works.
9. Shared invoice snapshots, current receipts/reversals/void state and rejection of every financial mutation/draft access attempt from client accounts.
10. Notification deduplication, opt-in preferences, revoked recipients, withdrawn content, failed delivery and safe retries.
11. Mobile and keyboard journeys: password autofill/show-hide, recovery links, accessible errors/focus, upload progress/failure/retry, business switching, empty/unavailable states and invoice printing.

Use unit tests for meaningful policy/state/arithmetic boundaries; avoid tests that merely mirror presentation markup. Run unit tests, typecheck, optimized build, portal integration checks and affected auth/management/operations/billing regressions. Existing integration results are historical evidence, not proof of the future portal implementation.

Before implementation, read the relevant installed Next.js guides for routing, cookies, authentication, mutations and caching as required by `AGENTS.md`. Follow the repository's code-quality review workflow after implementation. Update the README and earlier plans to point to the delivered scope without claiming unrun browser or production verification.

## Definition of done

An invited contact can sign in by email/password, accept access, choose the correct business, respond to published requests, follow shared progress, download released deliverables and view published invoices. The CA can publish/withdraw content and review portal submissions through existing workflows. Revocation and private-by-default visibility hold across pages, APIs, files and queued communications. Automated and interactive validation results are recorded, and remaining production limits are stated explicitly.

## Client authentication flow summary

CA invites contact -> contact opens invitation -> creates a password with their invited email -> verifies their email -> signs in -> explicitly accepts the invitation -> portal opens or shows a business chooser.

Returning contact -> email/password login -> live grants are checked -> authorized business opens. Existing accounts use their existing password. Forgot password uses the shared recovery flow. Client-only access requires no staff MFA, while staff entry retains the existing MFA requirement.

## Delivery verification

Implementation includes explicit CA publication/withdrawal controls, portal pages/APIs, real client uploads/replacements and private downloads, published invoice printing/receipts, notifications, opt-in email updates and daily due reminders. Migration 0009 is additive; existing records start private.

- 19 unit checks passed.
- 60 existing integration scenarios passed: authentication (11), firm/MFA (14), client management (10), operations/documents (12), invitations/management (5), and CA billing/compliance/automation (8). These used actual local PostgreSQL, Mailpit and private object storage.
- 11 portal scenarios passed, including invitation -> password creation -> verification -> explicit acceptance, safe publication/withdrawal, private uploads and concurrent replacements, exact-version releases, invoice receipts/reversals, scoped updates, opt-in reminder deduplication, archive/contact-email lifecycle, multi-business/mixed-role routing, revocation and logout.
- The portal suite also runs headless Chrome at mobile and desktop sizes: real password login, keyboard focus, a hydrated mobile upload, correct overview counts, overflow checks and invoice PDF printing passed. Screenshots were visually inspected. This is a focused browser smoke suite, not comprehensive accessibility/device certification.
- Overview counters are checked against authorized lists. Screenshot review found a correlated aggregate resolving the request_id idempotency field; the query now joins requests explicitly, and regression assertions cover the API and rendered count.
- Type checking and the final optimized production build passed. Total: 90 passing automated checks (19 unit checks, 60 existing integration scenarios, 11 portal/browser scenarios). Final whitespace checks passed, and the database audit found zero remaining portal fixture accounts.
- Four review passes covered behavior/tests, permissions and transactions, UI/data projections, and final regressions. Internal work status was removed from portal responses; file publication controls distinguish client submission feedback from file access; download links disable prefetch. No application dependencies were added or upgraded.
- Migration 0009 was reviewed and applied to the local development database. Drizzle Kit's Windows CLI hit its existing uv_os_get_passwd environment issue, so the installed package's migration API generated the SQL/snapshot. Referenced unique constraints were placed before their foreign keys before the migration was applied. Existing records/volumes were preserved.
- Every integration suite cleaned up only its own uniquely named fixtures and captured local messages. Production provider/deployment, full accessibility/device coverage, malware scanning and operational release readiness remain outside this milestone.
