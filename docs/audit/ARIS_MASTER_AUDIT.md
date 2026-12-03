# ARIS — Master Technical, Functional & API Audit

> **Audit Date:** 2026-12-02  
> **Repository:** `/home/siaziz/Desktop/ARIS_demo`  
> **Audit Mode:** Strict Read-Only Inspection (zero code, migration, or data modifications).  
> **Companion Deliverables in `docs/audit/`:**
> - [ARIS_ARCHITECTURE.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_ARCHITECTURE.md)
> - [ARIS_DATABASE_SCHEMA.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_DATABASE_SCHEMA.md)
> - [ARIS_ROLES_PERMISSIONS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_ROLES_PERMISSIONS.md)
> - [ARIS_API_INVENTORY.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_API_INVENTORY.md)
> - [ARIS_OPENAPI_SPEC.yaml](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_OPENAPI_SPEC.yaml)
> - [ARIS_FUNCTIONAL_INVENTORY.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_FUNCTIONAL_INVENTORY.md)
> - [ARIS_PERFORMANCE_ALGORITHMS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_PERFORMANCE_ALGORITHMS.md)
> - [ARIS_UI_UX_INVENTORY.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_UI_UX_INVENTORY.md)
> - [ARIS_SECURITY_AUDIT.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_SECURITY_AUDIT.md)
> - [ARIS_INTEROPERABILITY_READINESS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_INTEROPERABILITY_READINESS.md)
> - [ARIS_GAP_ANALYSIS_ROADMAP.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_GAP_ANALYSIS_ROADMAP.md)
> - [ARIS_PROJECT_CONTEXT.json](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_PROJECT_CONTEXT.json)

---

## 1. Executive Summary

- **Actual Product Purpose:** ARIS (**Africa Referee Intelligence System**) is a serverless football refereeing operations, designation, evaluation, discipline, training, and allowance-management platform built for national football federations and continental confederation (`CAF`) administrators.
- **Current Maturity:** **Production-capable MVP / v1.** Both `api/` and `site/` pass TypeScript (`tsc --noEmit`) with zero errors and have **949 passing automated tests** (`613` Worker tests across `105` files on real D1 + R2 via workerd; `336` frontend tests across `41` files).
- **Existing Functionality:** End-to-end referee registry, availability & conflict declarations, 7-role crew designation workflow (`draft -> awaiting_confirmation -> validated -> published`) with shared-core auto-fill, match results & 3-level decision tagging, weighted observer evaluations & dossiers, disciplinary cases & calendar-synced suspensions, licences & fitness tests & courses, fee scales & 3-check payment ledger & advances, referee self-service (`/me`), partnership CRM, and append-only audit logging.
- **Main Architecture:** Single Cloudflare Worker (`api/src/index.ts`) serving a Next.js 16 static export (`site/out`) and a Hono 4 REST API (`/api/v1/*`) backed by Cloudflare D1 (SQLite, 19 migrations), Cloudflare R2 (`aris-media`), and Cron Triggers (`*/15 * * * *` and `0 5 * * *`).
- **Main Strengths:** DB-enforced invariants (`CHECK` constraints, `UNIQUE` indexes, append-only triggers), atomic `db.batch()` writes with audit logging, strict 404-not-403 cross-country isolation, and a pure designation engine (`site/src/lib/core/engine.ts`) shared between browser and Worker.
- **Technical Limitations:**
  1. Staff UI relies on a monolithic `GET /api/v1/snapshot` payload loaded into a global in-memory store.
  2. Designation engine `travelHours` and `h2h`/`frictionRisk` use deterministic `hashCode()` heuristics (`engine.ts:52-59,134-135`), not real geo-coordinates or historical match records.
  3. **No video processing, computer vision, or live tracking feed exists**; positioning/heatmaps are manually entered (`PUT /matches/:id/officiating/:officialId`) and decision coordinates on `/heatmaps` are synthesized client-side from `minute` and `distance`.
  4. `/copilot` is a deterministic 4-language keyword matcher (`site/src/lib/copilot.ts`), not AI/LLM.
- **Operational Risks:** Email/SMS/WhatsApp outbox (`notification_outbox`) requires `RESEND_API_KEY` or `MAIL_WEBHOOK_URL` secrets to deliver; `sameOriginOnly` CSRF middleware currently blocks cross-origin `Bearer` API calls on unsafe HTTP methods.
- **API Maturity:** Strong internal REST v1 contract (~85 endpoints) with Zod validation and consistent error envelopes, **lacking** an official OpenAPI spec (now generated in `ARIS_OPENAPI_SPEC.yaml`), service-to-service auth, and outbound webhooks.

---

## 2. Technology Stack & Repository Architecture (Sections 2 & 3)

See [ARIS_ARCHITECTURE.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_ARCHITECTURE.md) for the full directory tree, Mermaid diagrams, and exact detected versions (`Next.js 16.4.3`, `React 19.2.8`, `Hono ^4.13.13`, `Zod ^4.6.6`, `Recharts ^3.10.1`, `Framer Motion ^13.1.0`, `Vitest 4.1.0/4.1.12`, `Wrangler ^4.149.0`).

---

## 3. Organizational Model & Authority (Section 4)

- **Multi-Country & Multi-Federation:** Supported. `countries` (ISO 3166-1 alpha-3) with `is_active = 1` each have at most one `federations` row (`0001_identity.sql:50-54`).
- **Multi-Competition, Divisions & Seasons:** Supported via `competitions` (`tier`: `d1 | d2 | cup | continental`, `gender`: `M | W`, `season`: `YYYY/YYYY`). Continental (`CAF`) competitions belong to `admin` (`access.ts:32`).
- **Multiple Leagues / Regional Organizations / Referee Commissions:** **Not modeled as separate tenants.** `officials.region` and `officials.league` are free-text metadata strings (`0004_officials.sql:15-16`). There is no `commission` role (`backend-rules.md:6`).
- **Tenant Isolation & Authority:**
  - `federation` seats (`users.federation_id`) are strictly isolated to one country (`countryFilter` / `assertCountry`, returning `404` on foreign records).
  - **Authority:** The **host federation** (`fixtures.country_code`, or `admin` for `CAF`) has authority over appointments, match validation, and **payments** (including paying neutral foreign officials, `payments.ts:179-182`). The **official's home federation** has authority over the official's registry file, licences, fitness, and discipline (`officials.ts`, `discipline.ts`, `training.ts`).

---

## 4. Referee Management (Section 5)

- **Profile & Identification (`officials` table, `0004_officials.sql`, `0019_scoutiq_compatibility.sql`):** `id`, `official_type` (`referee | assistant`), `matricule` (auto-generated `ARIS-<ISO3>-R0001` in `officials.ts:112-120`), `licence_number`, `full_name`, `initials`, `country_code`, `federation_id`, `affiliated_team_id`, `nationality`, `birth_date`, `city`, `region`, `league`, `intervention_zones` (JSON), `disciplines` (`football | futsal | football7`), `email`, `phone`, `photo_media_id`, `grade` (`CAF Elite | FIFA Listed | National D1 | Regional`), `status` (`active | suspended | training | elite-pool | unavailable | retired`), `var_qualified`, `years_active`, `bio` (`Localized` JSON).
- **Availability (`availability` table):** Absence of a row = available. States: `unavailable` (requires `reason`: `leave | work | injury | other`), `travelling`, `resting`. Declaring unavailability on a designated matchday notifies the federation (`officials.ts:390-405`).
- **Conflicts (`conflicts_of_interest`):** `kind` (`club | team | country`), `subject` (`country` validated against `countries.code`, `officials.ts:439`).
- **Medical & Fitness:** Medical is limited to private `documents` (`kind = 'medical'`). Fitness is tracked in `fitness_tests` (latest) and `fitness_test_history` (`training.ts:157-229`).

---

## 5. Referee Appointments (Section 6)

- **Supported Roles (`0005_fixtures.sql:37`):** `R` (Main Referee), `AR1`, `AR2`, `FOURTH`, `VAR`, `AVAR`, `OBS` (Observer). `slotsFor()` (`designations.ts:161-166`) provisions `R, AR1, AR2, FOURTH` always, `VAR, AVAR` if `var_enabled`, and `OBS` if `tier IN ('continental', 'cup') || importance >= 70`.
- **Lifecycle:** `draft -> awaiting_confirmation (POST /submit) -> validated (POST /validate) -> published (POST /publish)`. Any slot change on a `validated`/`published` match downgrades `designation_status` back to `awaiting_confirmation` (`designations.ts:111-117`).
- **Auto-fill & Algorithm:** See [ARIS_PERFORMANCE_ALGORITHMS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_PERFORMANCE_ALGORITHMS.md) for the exact scoring formula, hard/soft blockers, and override rules (`assertEligible`, `designations.ts:44-65`).
- **Responses, Replacement, Postponement, Cancellation:** Officials accept/decline via `POST /fixtures/:id/designations/:role/respond` (decline requires `reason >= 3` chars). Replacement requires a written `reason` (`>= 3` chars) and cancels any unpaid payment line for the outgoing official (`designations.ts:131-148`). Cancellation releases the crew and cancels unpaid payments; postponement keeps the crew (`fixtures.ts:114-137`).

---

## 6. Match Reports & Decision Tagging (Section 7)

- **Match Results:** Recorded via `POST /fixtures/:id/result` (`fixtures.ts:998-1039`) after `kickoffAt <= nowIso()`. Creates `matches` row (`score_source = 'official'`, `status = 'finished'`) and initializes `match_officiating`. Corrections via `PATCH /fixtures/:id/result` require `reason` and are audited.
- **Decision Tagging:** `POST /matches/:id/decisions` (`assessments.ts:156-177`) by `staff` or `tagger` using the 3-level taxonomy (`eventTaxonomy.ts`: 7 `event_type`s -> `sub_event` -> `outcome`). Decisions are deleted (`DELETE .../decisions/:decisionId`), never edited.
- **Missing Match Sheet Features:** Individual goals/scorers, substitutions, team lineups, and match abandonment workflows are **not implemented**.
- **Observer Assessments & Dossiers:** `OBS`-designated referee accounts (or `staff`) create/file `assessments` (`draft -> filed` or `overdue` at 48h via `cron.ts:99-120`). Reports remain confidential (`published = 0`) until `POST /assessments/:id/publish`. Referees can comment or contest (`POST /assessments/:id/comments`). `dossiers` store printable report pack metadata (`POST /dossiers`, `GET /dossiers/:id`).

---

## 7. Training, Licences, Performance, Positioning, Rankings & Finance (Sections 8–12)

- **Training & Licences (`training.ts`):** 5 licence kinds (`FIFA Badge`, `CAF Elite Panel`, `National D1`, `VAR Certification`, `Fitness Clearance`). `VAR Certification` automatically toggles `officials.var_qualified` (`syncVarQualification`). `cron.ts` alerts at 60 days for licences, 30 days for documents, and 7 days for fitness retests. Courses (`course | exam | camp`) support staff enrolment, self-enrolment, `exam_score` (`0–100`), and soft-closing (`closed_at`). Promotion/demotion is **manual** (`progressionFor()` in `site/src/lib/store/assessments.ts` is informational only).
- **Performance & Rankings:** Documented in full in [ARIS_PERFORMANCE_ALGORITHMS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_PERFORMANCE_ALGORITHMS.md). `overall` uses weighted `evaluation_criteria` (sum = 100); `rmcs_avg` and `arps` update via `0.1` EMA on filing. Rankings sort by `officials.arps` descending.
- **Positioning & Video:** **No video/CV/tracking integration exists.** Data is manually entered via `PUT /matches/:id/officiating/:officialId` (`105x68`m pitch). Decision sight-lines on `/heatmaps` are synthesized client-side (`heatmaps/page.tsx:75-89`).
- **Allowances & Finance (`payments.ts`):** ARIS **calculates, tracks, validates, and records** payments and advances, but **does not execute bank/mobile-money transfers** (payments are marked `paid` manually with a `payment_ref` and optional uploaded receipt). Enforces 3-flag DB check (`presence_confirmed`, `match_validated`, `expenses_verified`), append-only `payment_corrections`, `contest`/`resolve`, advance `settle`, and CSV export.

---

## 8. Database, Security, API, Quality & Interoperability (Sections 13–21)

- **Database Schema:** 26 tables + append-only triggers across 19 migrations — see [ARIS_DATABASE_SCHEMA.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_DATABASE_SCHEMA.md).
- **Auth & Permissions:** 4 roles (`admin`, `federation`, `referee`, `tagger`) — see [ARIS_ROLES_PERMISSIONS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_ROLES_PERMISSIONS.md).
- **API & OpenAPI:** ~85 endpoints — see [ARIS_API_INVENTORY.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_API_INVENTORY.md) and [ARIS_OPENAPI_SPEC.yaml](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_OPENAPI_SPEC.yaml).
- **Security:** See [ARIS_SECURITY_AUDIT.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_SECURITY_AUDIT.md).
- **Quality & Test Verification:**
  - `cd site && npm run typecheck && npm test`: `tsc --noEmit` passed; `41` test files, `336` tests passed.
  - `cd api && npm run typecheck && npm test`: `tsc --noEmit && tsc --noEmit -p scripts` passed; `105` test files, `613` tests passed (on real D1 + R2 via workerd).
- **Interoperability & Roadmap:** See [ARIS_INTEROPERABILITY_READINESS.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_INTEROPERABILITY_READINESS.md) and [ARIS_GAP_ANALYSIS_ROADMAP.md](file:///home/siaziz/Desktop/ARIS_demo/docs/audit/ARIS_GAP_ANALYSIS_ROADMAP.md).

---

## 9. Conclusions & Decisions for the Product Owner

### Verified Working Functionality
- Complete Cloudflare Worker + D1 + R2 + Next.js static export deployment architecture.
- 4-role RBAC (`admin`, `federation`, `referee`, `tagger`) with strict country/owner isolation (`404` on foreign records).
- Official registry, availability, conflicts, private R2 document management, and expiry alerts.
- 7-role designation lifecycle, optimistic concurrency, auto-fill + undo, and append-only `designation_history`.
- Weighted observer assessments, confidential-until-published release, referee contest/comment threads, and printable dossiers.
- Disciplinary incidents, cases, hearings, written defences, appeals, and calendar-synced suspensions.
- Licences (with VAR auto-sync), fitness history, courses/exams/self-enrolment.
- Dated fee scales, 3-check payment ledger, append-only corrections, advances, receipts, and CSV exports.
- Partnership CRM pipeline with atomic federation onboarding and public contact form.

### Unverified / Synthetic / Missing Functionality
- **Missing:** Video upload/playback, computer vision, live GPS/tracking feed ingestion, automated bank/mobile-money payment execution, AI/LLM copilot (currently keyword matcher), structured medical records, goals/substitutions/lineups/abandonment match sheets, server-side PDF rendering, and outbound integration webhooks / S2S auth.
- **Synthetic Heuristics:** `travelHours` and `h2h`/`frictionRisk` in `engine.ts` (`hashCode`), and decision sight-line coordinates in `heatmaps/page.tsx` (`minute`-based).
- **Unverified at Runtime in This Audit:** Live Cloudflare deployment, Resend/Webhook external notification delivery (depends on production secrets), and `api/scripts/parity-check.ts` against a live `wrangler dev` instance.

### Features That Must Not Be Rebuilt
- `site/src/lib/core/engine.ts` (shared designation engine), `api/src/routes/payments.ts` (financial ledger & DB invariants), `api/src/routes/fixtures.ts` (designation state machine), `api/src/lib/media.ts` (R2 magic-byte pipeline), and `api/src/lib/access.ts` (multi-tenant isolation).

### Critical Architectural Decisions & Questions for the Product Owner
1. **NAFCORA S2S Auth:** Should NAFCORA integrate via scoped API keys + HMAC-signed webhooks, or OAuth2 client credentials? (Requires exempting non-cookie S2S calls from `sameOriginOnly`.)
2. **Master Data Ownership:** When NAFCORA is connected, is NAFCORA the system of record for `countries`, `competitions`, `teams`, `stadiums`, and `fixtures` (with ARIS mapping via an `external_mappings` table)?
3. **Notification Delivery:** Will production use Resend (`RESEND_API_KEY`) for email and a custom `MAIL_WEBHOOK_URL` for SMS/WhatsApp?
4. **Positioning & Video Roadmap:** Is tracking data expected via third-party JSON/GPX import (e.g., Catapult/STATSports) rather than building a custom CV pipeline?
5. **Snapshot Scalability:** At what federation scale (officials/matches count) should `/snapshot` be decomposed into paginated endpoints?
