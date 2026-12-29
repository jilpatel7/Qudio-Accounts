# First-visit onboarding

## Goal

Introduce Qudio without blocking real work. Offer a short, skippable tour once per user and experience (firm managers, employees, client portal), with replay and page help always available.

## Delivery

1. Store versioned tour status, checklist visibility, and visited sections in PostgreSQL, separately from authentication metadata. Authenticate every request, check current firm membership or client grant, and validate mutation origins and action names.
2. Use Driver.js, loaded only when a tour starts, for a panel-by-panel walkthrough of every navigation option available to the current role. Use existing shadcn/Radix dialogs and controls for the welcome, checklist and Help interface. Match Qudio styling and reduced-motion preferences.
3. Target the workspace/business switcher, each available sidebar option or portal tab, search, profile and Help controls. Never open a native mobile dialog under the tour overlay. Omit invisible targets and destroy the tour when navigation or viewport changes invalidate its targets.
4. Show every sidebar entry as its own tour step. On mobile, temporarily expose the navigation rail during sidebar steps, then restore the normal layout. Explain portal tabs individually as well.
5. Give managers a checklist derived from actual firm/client/engagement/work records. Give employees and portal clients a short exploration checklist based on visited sections. Keep visits separate from claiming that a business action was completed. Preserve dismissal per user, with restoration in Help.
6. Offer page-specific explanations and a role-filtered panel guide. Tours explain the interface without creating records, navigating automatically, or changing permissions.

## Behavior

- First visit: a welcome dialog offers “Take a quick tour” and “Skip for now.” Skipping persists, and closing the dialog has the same effect.
- Completion, the close button, Escape, or clicking the overlay persist the appropriate completed/skipped state. Replay never reopens the welcome automatically.
- Progress is shared across browsers for that account. Manager, employee and client experiences are independent. Firm setup completion is calculated in the currently authorized firm.
- Help is present on every workspace and portal page. It includes replay, page help, the panel guide, and the checklist.
- A compact checklist with a single written progress summary and progress bar is available on overview pages; it can be dismissed and restored. A failed progress save is visible and retryable; unavailable help data never blocks the workspace.
- Tours are cleaned up on route changes and viewport changes, return keyboard focus to Help, and use accessible controls and reduced-motion settings.

## Validation

Run TypeScript and unit tests. Check API authentication, origin validation, input limits, per-user isolation, membership/grant revocation and durable preferences. Exercise welcome/skip/reload, completion/replay, role-specific tasks, checklist dismissal/restoration and progress, route cleanup, and desktop/mobile tour positioning in a real browser. Confirm that normal navigation, menus and forms still work.
