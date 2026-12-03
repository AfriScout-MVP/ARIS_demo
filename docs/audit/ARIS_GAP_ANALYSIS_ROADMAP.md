# ARIS — Gap Analysis & Recommended Roadmap

> **Guiding Principle:** Preserve all existing working features. Do **not** rebuild functional modules; extend and harden incrementally.

---

## 1. Existing Strengths (Do Not Rebuild)

1. **Designation Pipeline & Shared Engine** (`site/src/lib/core/engine.ts`, `api/src/routes/fixtures.ts`, `api/src/domain/designations.ts`) — Full lifecycle (`draft -> awaiting_confirmation -> validated -> published`), optimistic concurrency, append-only `designation_history`, and browser/server parity.
2. **Financial & Allowance Ledger** (`api/src/routes/payments.ts`, `0007_payments.sql`, `0015_operations.sql`) — Dated fee scales, 3-flag payment validation enforced in SQL, append-only `payment_corrections`, advances & settlement, contest/resolve, receipts in R2, and CSV formula neutralization.
3. **Multi-Tenant Country Isolation & Auth** (`api/src/lib/access.ts`, `api/src/middleware/auth.ts`, `api/src/lib/crypto.ts`) — PBKDF2-SHA256, `jti` revocation, `token_version` invalidation, 404-not-403 isolation, and magic-byte media sandboxing.
4. **Observer Assessments, Discipline & Training** (`assessments.ts`, `discipline.ts`, `training.ts`, `self-service.ts`) — Weighted grid, confidential-until-published reports, referee contests/defences, calendar-synced suspensions, VAR licence auto-sync, and 4-language UI (`fr`, `en`, `es`, `de`).
5. **Automated Test Suite** — 949 passing tests (613 Worker tests on real D1+R2 + 336 frontend tests).

---

## 2. Urgent Priorities (Security, Reliability & Scalability)

| Priority | Area | Gap / Issue | Recommended Action |
| :--- | :--- | :--- | :--- |
| **P0 — Urgent** | **S2S Auth & CSRF Separation** | `sameOriginOnly` (`security.ts:22-41`) blocks cross-origin `POST/PUT/PATCH/DELETE` even for `Bearer` tokens, and there is no S2S token/HMAC mechanism. | Exempt non-cookie `Bearer`/service-token requests from `sameOriginOnly` and add scoped service credentials before any external integration. |
| **P0 — Urgent** | **Outbox Delivery Configuration** | `notification_outbox` queues emails/SMS/WhatsApp, but nothing is sent unless `RESEND_API_KEY` or `MAIL_WEBHOOK_URL` is configured in Worker secrets (`api/README.md:129`). | Configure `RESEND_API_KEY` + `MAIL_FROM` (and `MAIL_WEBHOOK_URL` if SMS/WhatsApp is needed) in production Cloudflare secrets. |
| **P1 — High** | **Snapshot Scalability Bottleneck** | `GET /api/v1/snapshot` (`snapshot.ts:52-289`) loads all non-retired officials, 200 matches, 400 assessments, licences, courses, and fixtures in one 18-query batch into a global JS store. | Gradually migrate high-volume screens (`/referees`, `/assessments`, `/analytics`) to paginated domain endpoints (`/officials`, `/matches`, `/assessments`) while keeping `/snapshot` for lightweight overview. |
| **P1 — High** | **Real Geo-Distance & H2H Friction** | `travelHours` and `h2h` / `frictionRisk` in `site/src/lib/core/engine.ts:52-59,134-135` use `hashCode()` heuristics rather than real city coordinates or historical match counts. | Add optional `lat`/`lon` on `stadiums` / `officials.city` and compute real H2H match counts from `matches` in `DbEngineContext.load()`. |
| **P1 — High** | **OpenAPI Spec & S2S Webhooks** | No machine-readable OpenAPI spec existed in `api/docs/`, and no outbound webhook mechanism exists for appointment/result events. | Adopt `docs/audit/ARIS_OPENAPI_SPEC.yaml` in `api/docs/` and add an `integration_outbox` + `external_mappings` table when preparing NAFCORA interoperability. |

---

## 3. Optional / Product Evolution Improvements

| Priority | Area | Enhancement |
| :--- | :--- | :--- |
| **P2 — Medium** | **Match Event & Lineup Completeness** | `POST /fixtures/:id/result` records score + attendance; `match_decisions` logs refereeing events. Full match sheet items (goals/scorers, substitutions, team lineups, abandonment workflow) are not modeled. |
| **P2 — Medium** | **Positioning / Tracking Feed Ingestion** | Replace manual `PUT /matches/:id/officiating/:officialId` entry and client-synthesized decision coordinates (`heatmaps/page.tsx:75-89`) with real GPX/tracking JSON import and timestamped decision coordinates. |
| **P2 — Medium** | **Normalized Rankings** | Extend `/rankings` to support filtering/ranking by competition, season, and minimum matches officiated (`matches >= N`), rather than raw `officials.arps`. |
| **P2 — Medium** | **Admin Sub-Page Route Guards** | Add explicit frontend role checks on `/admin/countries`, `/admin/federations`, `/admin/partnerships`, `/admin/grid` so federation seats see a clean 403/redirect instead of API error toasts if they navigate directly by URL. |
| **P3 — Low** | **Repository Hygiene** | Remove retired GitHub Pages root static build artifacts (`index.html`, `_next/`, `*.html`, `*.txt`) once confirmed unused, and update `api/docs/backend-rules.md:4` to document the 4th role (`tagger`). |
