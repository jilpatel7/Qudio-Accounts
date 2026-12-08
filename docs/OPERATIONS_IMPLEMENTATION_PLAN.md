# Engagements, work and documents: CA-side implementation

## Outcome and delivery order

Deliver one working journey using the existing client and firm records:

Client -> engagement -> period-specific work -> document requests -> uploads and replacements -> review -> completed work.

The firm sidebar and client detail tabs show the same records. Existing registration, MFA, client scopes, archive rules and firm boundaries remain authoritative. No client portal login, invitation sending or billing is added in this milestone.

| Stage | Deliverable | Acceptance |
| --- | --- | --- |
| 1 | Model, migration and private storage foundation | Composite tenant/client links; credentials ignored; local S3 bucket rejects anonymous reads |
| 2 | Engagements | Create, edit, search/filter, pause/reopen/close a service; client and global lists agree |
| 3 | Work & Tasks | Explicit occurrences/periods, assignments, distinct target/statutory dates, priorities, notes, preparation/review/completion |
| 4 | Documents | Work-linked requests, multiple files, immutable file versions, review and replacement reasons, authenticated downloads |
| 5 | UI integration | Shared shadcn components, responsive tables/forms/dialogs, client tabs and live dashboard counts |
| 6 | Verification | Actual PostgreSQL/S3/HTTP checks, permission and concurrency negatives, unit checks, build and manual-review handoff |

## Model

- Engagement: firm/client, service name, category, cadence, start/end dates, description, active/paused/closed status, optimistic version and audit dates.
- Work item: engagement and the same firm/client, title, period label, internal target date, independent statutory due date, priority, assignee, optional different reviewer, internal notes, status and optimistic version.
- Document request: work and the same firm/client, title/instructions, optional due date, required-for-completion flag, minimum accepted file count, open/closed state and version.
- Document: one logical supporting file or deliverable under a work item; supporting files belong to a request. New uploads create immutable versions, not overwritten objects.
- Document version: object key, original filename, detected content type, byte size, SHA-256, uploader, pending/accepted/replacement-requested review, reviewer/reason/date and review version.
- Operations audit: scoped entity/action/time/actor metadata; no file bytes, secrets, tax identifiers or request payloads in logs.

Use composite foreign keys for firm/client/engagement/work/request/document links and unique per-firm creation request IDs. Versions reject stale saves and reviews. Database transactions serialize state transitions and file-version publication.

## Permissions

| Actor | Engagements | Work | Documents |
| --- | --- | --- | --- |
| Owner/admin | Manage within own firm | Manage, assign, review, complete/reopen | Request/upload/review/download within own firm |
| Employee | Read engagements of assigned clients | Read own assigned/reviewer work; assignee prepares/submits; reviewer reviews | Upload to own accessible open work; reviewers review/close requests; authenticated download of accessible work files |
| Unassigned employee / other firm / anonymous | Denied | Denied | Denied, including raw file downloads |

Employees need current firm membership AND current client assignment AND a work assignee/reviewer relationship for work/files. Assigning work does not silently grant access to a client. Revocation affects subsequent requests. Employees cannot change ownership, choose their own roles, or self-approve by editing review fields. Owners can finish their own solo work without a mandatory second person.

Archived clients are read-only, with authorized historical reads/downloads retained. Closed engagements reject new work and require existing work to be completed/cancelled before closing. Pausing prevents new occurrences while allowing already-created work to finish.

## State rules

- Engagements: active <-> paused; active/paused -> closed only when no unfinished work; manager can reopen to active.
- Work: to do -> in progress; in progress <-> blocked; in progress -> in review; reviewer/manager -> completed (assigned-reviewer work must first be submitted for review); managers cancel/reopen. Reopening a completed item requires an active or paused engagement.
- Completing work requires every required document request to be explicitly closed. No filing/submission to statutory portals is implied by completion.
- Requests stay open after upload. Closing requires at least the requested minimum number of latest accepted files and no pending/replacement-required latest files. Reopen before further upload/review changes to a closed request.
- A new file version starts pending review, preserving previous versions/review history. Replacement decisions require a reason. Downloading is always separately authorized.

## UI and shadcn

Use the installed shadcn Select and add shadcn Dialog, Button, Input, Textarea and Badge primitives with the current CSS tokens, spacing and focus states. Do not introduce a second theme or Tailwind migration. Forms expose errors and preserve input. Tables support scoped search, status/client filters and pagination. Detail pages show real counts, status actions, linked work/requests/files and audit history.

Client Engagements, Work & Tasks and Documents tabs reuse these views with an immutable client filter. The firm-wide modules aggregate authorized records. Dashboard work counts and deadlines come from the same queries, not mock data.

## Private file lifecycle

- Use AWS SDK v3 against a private S3-compatible bucket. Local Docker uses the maintained SeaweedFS image, pinned to 4.56. It publishes only the S3 port on loopback; internal master/filer/volume APIs are not published.
- Generate independent local root/setup credentials and bucket-scoped application credentials. Keep the S3 identity configuration under ignored `.openai/local/`; never print its values.
- Browser uploads go through an authenticated, same-origin, size-bounded server endpoint. Start with PDF, PNG/JPEG/WebP, UTF-8 CSV/text and XLSX/DOCX, up to 20 MiB per file. Enforce extension/type/header validation and a safe filename. Office ZIP signatures are checked but do not constitute malware scanning.
- Object keys are server-generated and independent of filenames. File bytes stay in object storage; PostgreSQL stores metadata only.
- Publish metadata only after a successful object write. Remove an unpublished object on transaction failure; keep a repairable record/log-free cleanup path if storage deletion fails.
- Download through an authorized API with no-store, attachment disposition and nosniff. Do not issue long-lived public or presigned download links that bypass revocation checks. Storage keys/credentials are never sent to the browser.
- Real document retention/deletion, antivirus/quarantine, production bucket encryption/backups and durable object reconciliation must be verified before production launch. Local uploads are not claimed virus-free.

## Explicit limits

Cadence is recorded, but occurrences are created explicitly. Automatic recurring generation and reminders need the separately planned durable worker and are not simulated with process timers. Statutory dates are entered by the firm; no automatic legal calendar or filing is promised. Client sharing/delivery is deferred to the client portal milestone. Existing client contacts remain separate from login accounts.

## References

- shadcn Select: https://ui.shadcn.com/docs/components/radix/select
- shadcn Dialog: https://ui.shadcn.com/docs/components/radix/dialog
- AWS SDK S3 examples: https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html
- SeaweedFS 4.56: https://github.com/seaweedfs/seaweedfs/releases/tag/4.56
- SeaweedFS S3 deployment: https://github.com/seaweedfs/seaweedfs/blob/master/docker/seaweedfs-compose.yml


## Delivered locally

All five delivery stages are implemented: the database/private-storage foundation, Engagements, Work & Tasks, Documents, and shared client/dashboard integration. Service forms and filters use the existing Select and Radix/shadcn Dialog composition, with CSS matching the workspace. Lists are paginated at 20 records; activity panels show the latest 20 events. Work includes a preparation/review lifecycle, cancellation/reopening, versioned notes, staff assignment and separate target/statutory dates.

Local verification covers the complete real database/object-storage workflow, concurrent edits, tenant/employee restrictions, stale reviews, request closure/completion gates, private download revocation, pagination, archive behavior and abandoned-upload recovery. The local integration fixtures and their objects are removed after testing. Interactive browser, keyboard and mobile visual QA must still be performed in a browser; server-rendered page checks do not replace it.

### Manual acceptance journey

1. Open Engagements and create a service for an active client.
2. Add a work item for a specific period. Assign an employee who already has client access; choose a different reviewer if needed.
3. Start preparation, add a required document request, and upload a file.
4. Review the file, request a replacement with a reason, and upload a new version. Check both downloads in the version history.
5. Accept the latest version, close the request, submit work for review, and complete it.
6. Add a final deliverable. Open the client's tabs and confirm they show the same engagement, work and files.
7. Check work filters, dashboard counts and mobile layouts. Remove the employee's client assignment and confirm their file download is denied.
8. Archive the client and confirm authorized historical downloads still work while writes are blocked.

Final automated verification: 14 unit tests, 12 operations integration scenarios and 10 client regression scenarios passed. Type checking and the production build passed. A scan of 39 public build assets found none of the private database, authentication or storage settings; integration fixture accounts remaining: zero. The temporary app server was stopped after testing.
