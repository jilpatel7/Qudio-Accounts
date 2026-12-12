# Complete the CA workspace

## Authorized scope

Complete the remaining CA features in the agreed order. Keep the existing operational modules and shadcn design system. Release readiness (hosting, production providers, backup/restore, malware scanning, monitoring and browser release certification) is excluded from this milestone. Normal implementation validation and access-control tests still apply.

| Order | Feature | Acceptance |
| --- | --- | --- |
| 1 | Team management | Owners/admins invite staff, see delivery/expiry, resend/revoke invitations, change permitted roles and remove staff. Acceptance requires a verified matching email and staff MFA. Owners cannot be silently removed or demoted. |
| 2 | CA client access management | Invite selected client contacts, track invitations and grants, resend/revoke, and revoke an accepted grant. Client records never become staff memberships. The client-facing portal and its email-OTP sign-in remain the following product phase. |
| 3 | Compliance Calendar | Month/list views, client/work-linked deadlines, separate target/statutory dates, filing status and acknowledgement references; manual dates, no invented legal calendar. |
| 4 | Billing & Collections | INR professional-fee drafts, line items, discounts/tax inputs, numbered issued invoices, printable invoice, manual payments/reversals, outstanding/overdue balances and client billing tab. Issued financial snapshots are immutable; voiding preserves history. No live payment gateway or statutory return submission. |
| 5 | Automation & notifications | PostgreSQL-backed durable queue and a separately runnable worker; recurring work rules, restart-safe generation, reminders, in-app inbox, delivery history and bounded retries. Sending is explicit/configurable; existing clients are not automatically emailed on upgrade. |
| 6 | Settings & import | Firm logo, legal/contact/billing details, timezone and notification preferences; bounded CSV template, preview/error report and explicit idempotent import confirmation. No silent merge or overwrite. |
| 7 | Search & reports | Permission-scoped search over actual clients/services/work/documents, paginated operational reports, and owner/admin collections reports and CSV exports. |
| 8 | Integration verification | Shared client tabs/dashboard, real local DB/mail/storage journeys, permission/revocation and concurrency tests, typecheck/build. Report actual completion and outstanding limits here. |

## Shared rules

- Staff operations require current firm membership and per-session MFA. Transactions recheck privileged roles. Employees keep assigned-client/work boundaries; billing and management reports are owner/admin only.
- Invitations use high-entropy single-use tokens stored only as hashes. Resend rotates the token. Acceptance rechecks expiry/revocation, verified email, inviter authority and firm/client state atomically.
- Queue payloads containing email links are encrypted using the established authentication crypto helpers. Public responses never expose tokens, encrypted payloads, storage keys or SMTP settings.
- Queue entries persist in PostgreSQL, have due times, attempts, leases and retry state, and survive app/worker restarts. No work is declared generated or mail delivered merely because it was queued. Delivery is at least once; deduplication keys and transactional state make domain effects idempotent.
- Local mail goes to Mailpit. No external provider, payment account or hosting subscription is required for local completion.
- Use integer paise and bounded decimal parsing for money, snapshot invoice seller/buyer/lines at issue, serialize numbering and payments, and derive balances from unreversed payments. Tax is explicitly configured by the firm; no claim of automatic tax compliance.
- Keep immutable financial history and private files. UI must distinguish saved, queued, delivered, failed and revoked states.
- Preserve existing data. Add reviewed migrations; never reset development volumes or rewrite applied migrations.

## Delivery tracking

All seven product stages are implemented locally. Team/client invitations and grants, compliance, billing, recurring work/reminders, preferences/logo/CSV import, and scoped search/reports are connected to the workspace. Verification is recorded below; release-readiness and the client-facing portal remain separate phases.

### Verification

- 19 unit tests cover authentication schema consistency, input validation, local configuration, file signatures, exact invoice arithmetic, invoice numbering, month-end recurrence and CSV parsing.
- 5 management integration scenarios passed with actual PostgreSQL and Mailpit: hashed/encrypted invitations, resend, single-use acceptance, role restrictions, separate client grants, revocation and page rendering.
- 7 CA completion integration scenarios passed with PostgreSQL, Mailpit and private S3: immutable invoice snapshots, concurrent payments/reversals, filing acknowledgements, idempotent CSV import, concurrent recurring generation, reminder deduplication, failed email backoff/retry, private logos and scoped pages/exports/search/notifications.
- Type checking (including unused-import/parameter checks), the optimized production build, and the 12-scenario operations regression suite passed. Final total: 43 passing automated checks. The public-asset scan checked 50 files and found no private settings; test fixture accounts remaining: zero. The temporary app server was stopped after verification.

### Local operation

Run database migrations before starting the app or worker. In separate terminals inside `ca-practice`:

```powershell
npm.cmd run dev:services
npm.cmd run db:migrate
npm.cmd run dev
```

```powershell
npm.cmd run worker
```

`npm.cmd run worker:once` processes one bounded cycle. The worker generates up to 10 missed periods per due rule (20 rules per cycle), queues up to 100 recipient reminders per cycle, and attempts up to 20 due mail jobs. Leases recover interrupted mail delivery; retries use backoff and five failed attempts lead to an explicit failed state. Delivery is at least once, with a stable message ID; SMTP cannot guarantee exactly-once delivery across a crash after acceptance by the mail server.

Email reminders start disabled and can be enabled in Settings; in-app reminders start enabled. Reminders are for authorized staff. Client communications beyond invitations connect to the later client portal phase. Every email reminder rechecks current membership, assignment, entity state, email and reminder preferences immediately before sending. Notifications also recheck current record visibility on reads.

Issued invoices use integer-paise calculations, a firm prefix, financial-year label and serialized sequence of at most six digits. The firm supplies tax treatment/rates/SAC/place of supply; this module does not determine tax liability or implement statutory e-invoicing/return filing. The number format was checked against the [CBIC invoice rules reference](https://cbic-gst.gov.in/pdf/amended-01012022-CGST-Rules-2017-Part-A.pdf#page=56); complete regulatory validation remains a professional/release check.

Reports export at most 5,000 matching records per request and neutralize spreadsheet formula prefixes. CSV import is capped at 200 rows/256 KB, requires a preview and explicit confirmation, and uses a persisted batch digest to reject request-ID reuse with changed contents. Calendar month views show up to 500 events with an explicit notice and a paginated full list.

Interactive browser/mobile/keyboard QA is not certified by the automated server-rendering checks. No production hosting or external provider rollout is included.


## Client portal follow-up

The subsequent client milestone is implemented with invitation-based password setup and email/password login (the user selected this instead of the original OTP proposal). See [the client portal implementation plan](CLIENT_PORTAL_IMPLEMENTATION_PLAN.md) for sharing rules, client journeys and current verification. The earlier CA delivery verification above remains a historical record.
