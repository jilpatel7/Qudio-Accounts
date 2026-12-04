# Qudio Accounts public website

Public marketing website for Qudio Accounts, a planned Indian CA firm management SaaS.

## Current scope

Responsive public website with a floating glass header, animated teal ribbon hero, keyboard-accessible product preview tabs, illustrated feature sections, a connected workflow, client billing overview, solo/team sections, client portal feature card with an illustrative mobile preview, and FAQs. Product illustrations use fictional data. There are no accounts, application workspace, client portal, uploads, payment processing, or stored customer records in this version.

The background is rendered with CSS gradients and transforms, with a small procedural grain texture. Background ribbons drift automatically and respect the system's reduced-motion preference. Scroll reveals use IntersectionObserver, with content visible when JavaScript or motion is unavailable. No animation dependencies or external fonts are required.

Client billing is confirmed as essential to the product MVP. It covers the firm's professional fees and collections, separate from SaaS subscriptions. Detailed invoice and payment rules remain future implementation work.

## Development

Use Node.js 22 or later. Run `npm install`, then `npm run dev`. On Windows where PowerShell restricts script execution, use `npm.cmd`.

Run `npm run typecheck` and `npm run build` to validate. Next.js exports the public site to `out/` for static hosting. `.openai/hosting.json` retains the registered private review Site identity.

The public site uses Next.js, TypeScript, shared CSS design tokens, and Lucide icons. The planned shadcn/ui application component foundation belongs to the later application stage. Registry tarball URLs pin available package versions because this environment has offline package access.

## Next stage

Review the public website's visual direction and content. Authentication, firm onboarding, live workspace and client portal flows are separate stages.
# Qudio-Accounts
