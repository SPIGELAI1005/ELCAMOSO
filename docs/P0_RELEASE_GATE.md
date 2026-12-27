# P0 release gate and rollback — ELCAMOSO

Scope: secure, repeatable release of the existing product, before changing onboarding, UI or sound. Production stays on the current deployment until the release is explicitly approved. No changes to the existing V8/V10, Ge-Squared, horse/carriage or aircraft sounds.

## Required pull request checks

- GitHub Actions **Release checks / quality**: migration ledger tests, public asset/privacy checks, TypeScript/lint no-new-issues ratchet, unit and integration tests, Vite build. Main already had typecheck and lint errors at the audited commit; the checked-in baseline records that debt instead of silently waiving it. Review and reduce the allowance over time; do not increase it to force a release.
- **Release checks / browser-smoke**: landing, route, GPS recovery, display size and Smiles modal regression on desktop and a mobile viewport. Uses synthetic location and no production data.
- Primary Vercel preview succeeds; browser smoke on that deployed preview; review CPU/audio behavior on real Tesla and iPhone before a public compatibility claim.
- Configure repository branch protection/rulesets to require both GitHub Actions checks and the ELCAMOSO Vercel check before merging. Workflows cannot configure branch protection by themselves. Do not waive failing checks or treat a green preview as production approval.

CI jobs use no deployment credentials. Preview builds never apply production DB migrations; local migration requires explicit opt-in. The P0 checks must not modify the connected production database, customer records, Stripe, or the user's car.

## Database release

The production Vercel build now requires a valid DB connection and fails if ledger verification fails. Prefer `DATABASE_URL_DIRECT` or `POSTGRES_URL_NON_POOLING` over the pooled runtime `DATABASE_URL`. Do not print URLs/secrets in logs.

- Pre-release: backup/snapshot and verify the production migration journal read-only against the candidate commit. Confirm code and schema are compatible with the **previous** deployment. Never change SQL in an already-applied migration: add a new forward migration instead.
- Normal release: the production build verifies each journal timestamp and SHA-256 hash against Drizzle’s recorded ledger. It cannot apply pending migrations, even if an inherited `MIGRATE_ON_BUILD=1` is set. This permits a code-only release without making unapproved schema changes.
- Separate migration pipeline: pending migrations require explicit authorization, backup and verified application before the code release. For local or CI non-production, no DB connection is required. `MIGRATE_ON_BUILD=1` is an explicit opt-in for a selected non-production connection, not a way to silently target production.
- A mismatch is a release blocker, not an instruction to rewrite the production ledger. Investigate with the DBA and repair forward after backups; do not blindly replay a migration.
- Serialize production migration/deploy runs; if deploying externally, use a locked deployment environment and prevent concurrent migration runs.

## Production acceptance (parked/synthetic tests only)

1. Verify the production alias is serving the approved commit and the production migration log says all journal entries verified.
2. Open public landing/Sounds and audition a free sound. Start from /drive with usable test GPS, verify sound/Stop; deny GPS, verify recovery guide; verify 1× and 2× and settings-only changes while parked.
3. Using isolated authorized test accounts, verify Google/email sign-in, session revocation and account deletion, entitlements, payment portal, and safe rewards. Check Stripe in test mode only; never initiate a real charge or manipulate a real customer's balances.
4. Verify optional AI off by default, when opted in only sanitized aggregate/prompt sent, and deterministic local fallback works with provider unavailable. No raw location or route uploads.
5. Check browser console, audio/headroom and time-to-first-sound on supported hardware; confirm airplane/carriage/V8/V10 signatures are untouched. Production smoke is not a physical road test.

## Rollback

Do not deploy if any required check fails. If a release degrades production, restore the previous healthy Vercel deployment/alias first and verify the public pages and auth. Roll back application code, not database schema blindly; prefer a forward-compatible fix. If a migration is not backwards compatible, stop deployment and prepare a versioned recovery plan with a verified backup before applying. Keep the prior production deployment available and record its commit and alias. Retest the original failure after restoration.
