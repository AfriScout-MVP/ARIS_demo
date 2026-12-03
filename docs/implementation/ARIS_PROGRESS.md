# ARIS — Implementation Progress & Audit Reconciliation

**Date:** 2026-12-02  
**Branch:** `main`  
**Master Plan Version:** 1.0  

## 1. Audit Reconciliation & Discrepancies

- **Baseline:** 949 passing tests verified locally (`api/`: 105 files / 613 tests; `site/`: 41 files / 336 tests).
- **Discrepancies noted vs Master Plan / Audit:**
  1. `api/migrations/0019_scoutiq_compatibility.sql` was present as an untracked migration with uncommitted column-alignment edits across 49 API files (passing all 613 tests).
  2. `RequireRole` guards were already present on `/federations`, `/discipline`, `/finance`, `/analytics`, `/admin/accounts`, `/admin/partnerships`, `/admin/federations`, `/admin/countries`, `/admin/competitions`, `/admin/teams`, `/admin/grid`, `/admin/audit`.
  3. `api/docs/backend-rules.md` previously omitted `tagger` (now updated).
  4. `notification_outbox` existed (`api/src/routes/outbox.ts`), but did not expose provider configuration status without secrets (now added).
  5. `sameOriginOnly` in `api/src/middleware/security.ts` is preserved for cookie CSRF safety; future M2M credential separation is documented in `docs/interop/README.md`.
  6. Retired GitHub Pages root static artifacts (`index.html`, `_next/`, etc.) are confirmed unused by `.github/workflows/ci.yml` and `.github/workflows/deploy.yml` (which build `site/out`), and left untouched for a dedicated cleanup commit.

## 2. Phase Completion Tracker

| Gate | Status | Implemented Deliverables |
|---|---|---|
| **P0** | Done | Updated `api/docs/backend-rules.md`; added `provider` health status to `GET /api/v1/notifications/outbox`; added `rateLimit` middleware (`api/src/lib/rate-limit.ts`) on `/snapshot` & `/fixtures/autofill`; added heuristic/synthetic provenance notes in `/arae` and `/heatmaps` across all 4 locales. |
| **P1A** | Done | Added `api/migrations/0020_leagues_and_delegations.sql` (`leagues`, widened `users.role` for `'league'`, `user_memberships`, `competition_delegations`, organizer/payer ownership columns, optional coords & positioning provenance); added `api/src/lib/capabilities.ts`, workspace resolution in `api/src/middleware/auth.ts` (`X-Workspace-Org`), delegation & league helpers in `api/src/lib/access.ts`, and routes `/api/v1/leagues`, `/api/v1/delegations`, `/api/v1/memberships`, plus `league` account creation in `/api/v1/users`. |
| **P1B** | Done | Added `league` role & `WorkspaceSelect` switcher in `site/src/components/layout/Topbar.tsx`, updated `nav-items.ts` & all 4 locale packs, added `/admin/leagues`, `/admin/delegations`, and `/admin/permissions` static-export-compatible pages with `RequireRole`. |
| **P1C** | Done | Scoped `fixtures.ts` (delegation checks + independent validation SoD), `officials.ts` (minimal eligibility projection, hiding private documents/conflicts), `payments.ts` (payer ownership + preparer/approver SoD), `assessments.ts`, `reports.ts`, `audit.ts`, and `engine-ctx.ts` (`fixtureScope`). Verified with `api/test/isolation/leagues-delegations.test.ts`. |
| **P1D** | Done | Scoped `GET /api/v1/snapshot` server-side for `league` workspaces via delegated competitions; added `GET /api/v1/reports/data-quality`. |
| **P2** | Done | Added optional `lat`/`lon` Haversine straight-line travel estimates and real `matches` H2H counts in `DbEngineContext` (`api/src/domain/engine-ctx.ts` & `site/src/lib/core/engine.ts`); added CSV/JSON positioning import (105 × 68 m) in `PositioningDialog.tsx` and `/reports/data-quality` page. |
| **P3** | Done | Verified `.github/workflows/ci.yml` & `deploy.yml` do not reference retired root static artifacts; verified Next.js static export (`site/out`). |
| **P4** | Done | Created `docs/interop/README.md` neutral API boundary specification and `api/migrations/0021_external_mappings.sql` optional mapping table with zero live NAFCORA/ScoutIQ dependencies. |
