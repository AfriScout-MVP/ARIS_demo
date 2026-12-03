# ARIS — Repository & System Architecture

> **Audit Scope:** Read-only architectural inspection of `/home/siaziz/Desktop/ARIS_demo` (as of 2026-12-02).  
> **Constraint:** ARIS operates as a completely independent platform; no shared databases, shared authentication, or runtime dependencies on NAFCORA or ScoutIQ are implemented.

---

## 1. High-Level Architecture

ARIS (**Africa Referee Intelligence System**) is a serverless full-stack web application deployed on **Cloudflare Workers**. A single Worker (`api/src/index.ts`) serves both:

1. **Static Frontend (`site/out`)** — A Next.js 16 static export (`output: "export"`, `site/next.config.ts`) bound via Cloudflare Workers Static Assets (`ASSETS` binding, `api/wrangler.jsonc:10-17`).
2. **REST JSON API (`/api/*`)** — A Hono 4 (`hono ^4.13.13`) application routed first via `"run_worker_first": ["/api/*"]` (`api/wrangler.jsonc:16`), backed by **Cloudflare D1 (SQLite)** (`DB` binding), **Cloudflare R2** (`MEDIA` binding, bucket `aris-media`), and **Cloudflare Cron Triggers** (`*/15 * * * *` and `0 5 * * *`).

Because the static app and the API share the exact same origin, **CORS is not required** and session authentication uses a same-origin `HttpOnly; SameSite=Lax` cookie (`aris_session`) alongside optional `Authorization: Bearer <jwt>` support (`api/src/middleware/auth.ts:76-78`).

```mermaid
flowchart TB
    subgraph Client["Browser / API Client"]
        UI["Next.js 16 Static SPA\n(React 19, Tailwind 4, Recharts 3)"]
        CoreUI["Shared Designation Engine\n(site/src/lib/core/engine.ts)"]
        UI --> CoreUI
    end

    subgraph CF["Cloudflare Edge (Single Worker: aris)"]
        Worker["Hono 4 Router\n(api/src/index.ts)"]
        Assets["Workers Static Assets\n(site/out)"]
        MW["Middleware Chain\nsecurityHeaders -> sameOriginOnly -> authenticate"]
        CoreAPI["Shared Designation Engine\n(@core/engine)"]
        Cron["Cron Triggers\n(*/15 * * * * | 0 5 * * *)"]

        Worker -->|"/api/*"| MW
        Worker -->|"/*"| Assets
        MW --> CoreAPI
    end

    subgraph Storage["Cloudflare Persistence & External Delivery"]
        D1[("Cloudflare D1 (SQLite)\nARIS_DB (19 migrations)")]
        R2[("Cloudflare R2\naris-media")]
        Resend["Resend HTTPS API\n(Optional: RESEND_API_KEY)"]
        Webhook["Notification Webhook\n(Optional: MAIL_WEBHOOK_URL)"]
    end

    Client -->|"HTTPS (Same-Origin Cookie / Bearer)"| Worker
    MW -->|"SQL (Batch + Triggers + CHECKs)"| D1
    MW -->|"Binary Objects (<=8MB)"| R2
    Cron -->|"runFrequent / runDaily"| D1
    Cron -->|"drainOutbox"| Resend
    Cron -->|"drainOutbox"| Webhook
```

---

## 2. Technology Stack & Detected Versions

| Layer | Technology | Version / Spec | Evidence |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | Next.js (Static Export) | `16.4.3` | `site/package.json:17`, `site/next.config.ts:8` |
| **UI Library** | React / React DOM | `19.2.8` | `site/package.json:18-19` |
| **Styling / UI** | Tailwind CSS + PostCSS + `clsx` + `tailwind-merge` | Tailwind `^4`, `clsx ^2.1.1`, `tailwind-merge ^3.6.0` | `site/package.json:14,21,24,30` |
| **Charts & Visualization** | Recharts + Custom SVG Pitch | `recharts ^3.10.1` | `site/package.json:20`, `site/src/components/pitch/Pitch.tsx` |
| **Animation** | Framer Motion | `^13.1.0` | `site/package.json:16` |
| **State Management** | React Context + In-Memory Store (`applySnapshot`) + `localStorage` (`persistent-store.ts`) | Custom | `site/src/lib/dataset/DatasetProvider.tsx`, `site/src/lib/store/index.ts` |
| **i18n** | Custom JSON dictionary (`fr`, `en`, `es`, `de`) | Custom | `site/src/locales/{fr,en,es,de}/*.json` |
| **Backend Runtime** | Cloudflare Workers (`nodejs_compat`, `compatibility_date: 2026-10-01`) | `wrangler ^4.149.0` | `api/wrangler.jsonc:7-8`, `api/package.json:35` |
| **API Framework** | Hono | `^4.13.13` | `api/package.json:24` |
| **Schema Validation** | Zod | `^4.6.6` | `api/package.json:25` |
| **Database** | Cloudflare D1 (SQLite) | 19 SQL migrations (`0001`–`0019`) | `api/migrations/` |
| **ORM** | **None** — Raw parameterized D1 prepared statements & `db.batch()` | N/A | `api/src/routes/*.ts` |
| **Object Storage** | Cloudflare R2 (`aris-media`) + `media_assets` SQL index | 8 MB limit, magic-byte sniff | `api/src/lib/media.ts:15-68` |
| **Authentication** | Custom WebCrypto PBKDF2-SHA256 (100k iter) + HS256 JWT (`jti` revocation + `token_version`) | WebCrypto API | `api/src/lib/crypto.ts:3-92` |
| **Authorization** | Custom 4-role RBAC (`admin`, `federation`, `referee`, `tagger`) + country/owner scoping | `api/src/lib/access.ts` | `api/src/lib/access.ts:10-108` |
| **Background Jobs** | Cloudflare Cron Triggers (`*/15 * * * *`, `0 5 * * *`) | `api/src/cron.ts` | `api/wrangler.jsonc:39` |
| **Notifications** | In-app (`notifications`) + Outbox (`notification_outbox`) via Resend API or Webhook | Optional | `api/src/lib/notify.ts:139-219` |
| **Testing** | Vitest (`4.1.12` site, `4.1.0` api) + `@cloudflare/vitest-plugin ^1.4.0` (workerd D1+R2) | 41 site files / 105 api files | `site/package.json:32`, `api/package.json:28,34` |
| **CI/CD** | GitHub Actions (`ci.yml`, `deploy.yml`), Node 22 | `actions/checkout@v4`, `setup-node@v4` | `.github/workflows/ci.yml`, `.github/workflows/deploy.yml` |
| **Video / CV / AI / ML** | **None** — No video processing, no CV, no ML/AI libraries. `/copilot` is a deterministic keyword matcher. | N/A | `site/src/lib/copilot.ts:1-10` |

---

## 3. Repository Directory Tree

```text
ARIS_demo/
├── .github/workflows/
│   ├── ci.yml                     # PR/branch CI: Worker typecheck+tests, Site typecheck+lint+tests+build
│   └── deploy.yml                 # Main branch deploy: bootstrap CF D1/R2, migrate, wrangler deploy, smoke test
├── api/                           # Cloudflare Worker Backend
│   ├── docs/
│   │   ├── api-contract.md        # HTTP v1 API documentation
│   │   └── backend-rules.md       # Contributor invariants & rules
│   ├── migrations/                # 0001_identity.sql .. 0019_scoutiq_compatibility.sql
│   ├── scripts/                   # cf-bootstrap.sh, d1.ts, create-user.ts, demo-accounts.ts, parity-check.ts, seed/
│   ├── seed/demo-data.ts          # Synthetic 3-country demo dataset
│   ├── src/
│   │   ├── index.ts               # Hono app entry point, middleware, v1 router mounting, fetch/scheduled exports
│   │   ├── env.ts                 # Env bindings, Role, Locale, AuthUser, AppEnv types
│   │   ├── cron.ts                # runScheduled, runFrequent (outbox), runDaily (suspensions, licences, history, prune)
│   │   ├── domain/                # designations.ts, document-expiry.ts, engine-ctx.ts, eventTaxonomy.ts, freshness.ts, mappers.ts, matches.ts, official-links.ts, recovery-mail.ts
│   │   ├── lib/                   # access.ts, audit.ts, crypto.ts, csv.ts, http.ts, localized.ts, media.ts, notify.ts, time.ts
│   │   ├── middleware/            # auth.ts (authenticate, requireRole, staff), security.ts (securityHeaders, sameOriginOnly)
│   │   └── routes/                # 25 route modules (auth, users, federations, countries, teams, media, officials, official-removal, documents, fixtures, competitions, notifications, outbox, audit, payments, assessments, officiating, discipline, training, self-service, reports, snapshot, me, partnerships, public)
│   ├── test/                      # 105 Vitest test files running on workerd D1 + R2
│   ├── package.json
│   └── wrangler.jsonc             # Worker, D1, R2, Assets, Crons config
├── site/                          # Next.js 16 Frontend
│   ├── cloudflare/_headers        # Static asset security/cache headers
│   ├── src/
│   │   ├── app/
│   │   │   ├── (product)/         # Staff & Tagger routes wrapped in DataGate(area="staff") + AppShell
│   │   │   ├── me/                # Referee self-service portal wrapped in DataGate(area="personal") + PersonalShell
│   │   │   ├── reset-password/    # Public password reset page
│   │   │   ├── layout.tsx         # Root layout (LocaleProvider, ThemeProvider, ToastProvider, DatasetProvider, ScopeProvider, AppointmentsProvider)
│   │   │   └── not-found.tsx
│   │   ├── components/            # Domain & UI components (admin, auth, charts, layout, matches, me, officials, officiating, partnerships, pitch, ui)
│   │   ├── lib/
│   │   │   ├── core/              # PURE SHARED ENGINE (engine.ts, types.ts) bundled into BOTH api and site
│   │   │   ├── api/               # Typed fetch wrappers over /api/v1/*
│   │   │   ├── store/             # Client-side in-memory store populated by GET /api/v1/snapshot
│   │   │   ├── dataset/           # DatasetProvider (session, snapshot, notification polling)
│   │   │   ├── scope/             # ScopeProvider (admin multi-country filter vs federation locked country)
│   │   │   ├── appointments/      # AppointmentsProvider (designation mutations + optimistic/versioned state)
│   │   │   └── ...                # copilot.ts, assignment.ts, roles.ts, i18n/, matches/, etc.
│   │   └── locales/               # fr, en, es, de JSON bundles
│   ├── test/                      # 41 Vitest test files
│   └── next.config.ts             # Static export + dev API proxy rewrite
├── README.md
└── [Retired Root Static Files]    # index.html, _next/, *.html, *.txt — retired GitHub Pages demo build (frozen)
```

---

## 4. Module Organization & Shared-Core Architecture

A defining architectural feature of ARIS is the **shared pure designation engine** in `site/src/lib/core/`:
- `site/src/lib/core/engine.ts` and `site/src/lib/core/types.ts` contain zero DOM, React, or Worker dependencies.
- The frontend (`site/src/lib/assignment.ts`) imports it to rank candidates and display eligibility blockers in real time.
- The backend (`api/src/routes/fixtures.ts:3`, `api/src/domain/designations.ts:2`) imports it via the `@core/*` TypeScript path alias (`api/tsconfig.json`) and feeds it via `DbEngineContext` (`api/src/domain/engine-ctx.ts:265-387`).
- `api/scripts/parity-check.ts` verifies that browser and server produce identical candidate scores and blockers across all seeded fixture slots.

---

## 5. Request Lifecycle & Middleware Pipeline

```mermaid
sequenceDiagram
    participant B as Browser / Client
    participant S as securityHeaders & sameOriginOnly
    participant A as authenticate (auth.ts)
    participant G as v1 Gates (index.ts)
    participant R as Route Handler
    participant D as D1 / R2

    B->>S: HTTP Request (/api/v1/...)
    S->>S: Set nosniff, no-referrer, no-store, CORP: same-origin
    alt Unsafe Method (POST/PUT/PATCH/DELETE)
        S->>S: Verify Origin or Sec-Fetch-Site == same-origin
    end
    S->>A: Check Bearer token or aris_session cookie
    A->>A: Verify HS256 JWT signature, exp, jti
    A->>D: SELECT user + fed_status + country_active + revoked_tokens
    A->>G: Set context variables (user, ip, viaCookie, token)
    alt /auth/*, /media/*, /public/*
        G->>R: Bypass sign-in gate
    else Protected /api/v1/*
        G->>G: Enforce user != null (401)
        G->>G: Enforce !mustChangePassword (403 password_change_required)
        G->>G: If role == 'tagger', enforce taggerMayReach() (403)
        G->>R: Dispatch to domain router
        R->>D: Zod validation -> Scope check -> db.batch([write, auditStmt, notifyStmts])
    end
```

---

## 6. Deployment Architecture

- **Single-Worker Edge Deployment:** `wrangler deploy` publishes `api/src/index.ts` along with `../site/out` static assets.
- **Database & Storage Provisioning:** `.github/workflows/deploy.yml` runs `api/scripts/cf-bootstrap.sh` to ensure D1 (`ARIS_DB`) and R2 (`aris-media`) exist, applies `api/migrations/*.sql` via `npm run db:migrate:remote`, deploys the Worker, pushes secrets (`JWT_SECRET`, optional `MAIL_WEBHOOK_URL`, `MAIL_WEBHOOK_TOKEN`), and smoke-tests `GET /api/health`.
- **Legacy Root Artifacts:** Root-level `*.html`, `*.txt`, and `_next/` files are a retired GitHub Pages static build (`README.md:9`) and are not served by the Cloudflare Worker.

---

## 7. Architectural Strengths & Technical Debt

### Strengths
1. **Database-Enforced Invariants:** Critical business rules (e.g., `payments` cannot be `paid` without `presence_confirmed`, `match_validated`, `expenses_verified`, and `paid_at`; `designation_history`, `audit_log`, `payment_corrections`, `partnership_events` are append-only via SQLite `BEFORE UPDATE`/`BEFORE DELETE` triggers; `disciplinary_cases` suspension date/ref checks) are enforced in SQL (`api/migrations/*.sql`), not just TypeScript.
2. **Atomic Write + Audit Pattern:** Every mutation uses `db.batch([...])` combining the domain `INSERT/UPDATE/DELETE`, `auditStmt(...)`, and `notifyStmts(...)` so state changes and audit logs commit or roll back together.
3. **Zero-Drift Designation Engine:** Sharing `site/src/lib/core/engine.ts` between client and server prevents UI/API eligibility mismatches.
4. **404-Not-403 Cross-Tenant Isolation:** Foreign-country records return `404` to federation seats and taggers, preventing existence enumeration.

### Technical Debt & Bottlenecks
1. **Snapshot Monolith (`GET /api/v1/snapshot`):** Staff UI loads the entire working dataset (up to 200 matches, 400 assessments, all non-retired officials, all licences, courses, fitness tests, availability, and fixtures in window) in a single 18-query `db.batch()` (`api/src/routes/snapshot.ts:73-146`) into a mutable global JS module store (`site/src/lib/store/`). As federations scale to thousands of officials/matches, this will hit D1 query/payload limits and memory bottlenecks.
2. **Synthetic Engine Heuristics:** `travelHours` and `h2h`/`frictionRisk` in `site/src/lib/core/engine.ts:52-59,134-135` use deterministic string hashing (`hashCode`) rather than real geospatial coordinates or historical match counts.
3. **No Automated Test Coverage for Cron/Outbox Delivery End-to-End with External Providers:** External delivery (`Resend` / `MAIL_WEBHOOK_URL`) is optional and unconfigured by default (`api/README.md:129`).
4. **Retired Root Build Clutter:** The root directory still contains the retired GitHub Pages HTML/JS export (`index.html`, `_next/`, etc.), which can confuse external developers inspecting the repository root.
5. **Minor Documentation Drift:** `api/docs/backend-rules.md:4` still mentions "Three roles" despite migration `0017_tagging.sql` adding the 4th role (`tagger`).
