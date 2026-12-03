# ARIS — Frontend & UI/UX Inventory

> **Framework:** Next.js 16.4.3 (Static Export `output: "export"`), React 19.2.8, Tailwind CSS 4, Recharts 3.10.1, Framer Motion 13.1.0.  
> **Languages:** French (`fr`, default), English (`en`), Spanish (`es`), German (`de`).

---

## 1. Application Sitemap

```mermaid
flowchart LR
    Root["/ (Signed-out: Landing | Staff: Overview)"] --> Ops["Operations"]
    Root --> Perf["Performance"]
    Root --> People["People"]
    Root --> Org["Organization"]
    Root --> Admin["Admin (/admin)"]
    Me["/me (Referee Portal)"] --> Conv["/me/convocation?fixture=..."]
    Me --> Slip["/me/slip?id=..."]
    Me --> MeNotif["/me/notifications"]
    Reset["/reset-password?token=..."]

    Ops --> Cal["/calendar"]
    Ops --> Arae["/arae"]
    Ops --> Cop["/copilot"]

    Perf --> DE["/decision-engine (Staff + Tagger)"]
    Perf --> Ass["/assessments"]
    Perf --> Heat["/heatmaps"]
    Perf --> Rank["/rankings"]
    Perf --> Comp["/compare"]

    People --> Refs["/referees"]
    Refs --> RefProf["/referees/profile?id=..."]
    People --> Dev["/development"]
    People --> Disc["/discipline"]

    Org --> Fed["/federations (Admin)"]
    Org --> Fin["/finance"]
    Org --> Ana["/analytics"]
    Org --> Rep["/reports"]

    Admin --> Acc["/admin/accounts"]
    Admin --> Part["/admin/partnerships (Admin)"]
    Admin --> AFed["/admin/federations (Admin)"]
    Admin --> ACty["/admin/countries (Admin)"]
    Admin --> ACmp["/admin/competitions"]
    Admin --> ATm["/admin/teams"]
    Admin --> AGrid["/admin/grid (Admin)"]
    Admin --> AAud["/admin/audit"]
```

---

## 2. Complete Screen & Route Inventory

| Route | Component (`site/src/app/...`) | Purpose | Roles | Data Source | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/` (signed out) | `Landing.tsx` | Public marketing/overview + demo contact form | Public | `GET /public/summary`, `GET /public/countries`, `POST /public/contact` | Verified |
| `/` (signed in) | `(product)/page.tsx` | Staff executive overview KPIs, trends, alerts | `admin`, `federation` | `GET /snapshot` (store) | Verified |
| `/calendar` | `(product)/calendar/page.tsx` | Fixture calendar, crew slots, manual assign, auto-fill, undo, submit/validate/publish, result entry, postpone/cancel | `admin`, `federation` | `GET /snapshot`, `/fixtures/*` | Verified |
| `/arae` | `(product)/arae/page.tsx` | ARAE Designation Engine queue & candidate scoring breakdown | `admin`, `federation` | `GET /snapshot` + `@core/engine` + `/fixtures/*` | Verified |
| `/copilot` | `(product)/copilot/page.tsx` | Deterministic keyword Q&A assistant over loaded snapshot | `admin`, `federation` | In-memory store (`copilot.ts`) | Verified (Non-AI) |
| `/decision-engine` | `(product)/decision-engine/page.tsx` | Match Review & Decision Tagging (`TaggerMatchReview` for tagger) | `admin`, `federation`, `tagger` | `GET /snapshot`, `GET /matches/*`, `POST/DELETE .../decisions` | Verified |
| `/assessments` | `(product)/assessments/page.tsx` | Observer evaluation reports, filing, releasing, comment/contest threads | `admin`, `federation` | `GET /snapshot`, `/assessments/*`, `/assessment-comments` | Verified |
| `/heatmaps` | `(product)/heatmaps/page.tsx` | Pitch heatmap, diagonal corridor, physical metrics, pressure timeline, manual entry dialog | `admin`, `federation` | `GET /matches/:id`, `PUT /matches/:id/officiating/:officialId` | Verified (Manual/Synthetic spots) |
| `/rankings` | `(product)/rankings/page.tsx` | Referee ARPS rankings, level filter, zone leaders, movers | `admin`, `federation` | `GET /snapshot` (`rankingsFor`) | Verified |
| `/compare` | `(product)/compare/page.tsx` | Side-by-side 2-referee comparison & Recharts radar | `admin`, `federation` | `GET /snapshot` (`radarFor`, `sharedAxes`) | Verified |
| `/referees` | `(product)/referees/page.tsx` | Referee & assistant directory + add/edit dialogs | `admin`, `federation` | `GET /snapshot`, `/officials/*` | Verified |
| `/referees/profile` | `(product)/referees/profile/RefereeProfile.tsx` | Static profile page (`?id=...`): bio, docs, availability, conflicts, radar, progression | `admin`, `federation` | `GET /officials/:id`, `GET /snapshot` | Verified |
| `/development` | `(product)/development/page.tsx` | Licences, fitness tests, training courses, enrolments & exam scores | `admin`, `federation` | `GET /snapshot`, `/licences/*`, `/fitness/*`, `/courses/*` | Verified |
| `/discipline` | `(product)/discipline/page.tsx` | Incidents, disciplinary cases, hearings, sanctions, appeals, defences | `admin`, `federation` | `GET /incidents`, `GET /cases` | Verified |
| `/federations` | `(product)/federations/page.tsx` | Cross-federation comparison & data freshness | `admin` | `GET /snapshot` (`federationRows`) | Verified |
| `/finance` | `(product)/finance/page.tsx` | Payments, fee scales, advances, corrections, receipts, CSV export | `admin`, `federation` | `GET /payments`, `GET /fee-scales`, `GET /advances` | Verified |
| `/analytics` | `(product)/analytics/page.tsx` | Continental/country ARPS trends, zone distribution, workload | `admin`, `federation` | `GET /snapshot` | Verified |
| `/reports` | `(product)/reports/page.tsx` | Post-match dossiers + operational CSV/JSON reports (`overview`, `workload`, `absences`, `fees`, `reconciliation`) | `admin`, `federation` | `GET /dossiers/*`, `GET /reports/*` | Verified |
| `/notifications` | `(product)/notifications/page.tsx` | Staff notification center + outbox viewer/retry | `admin`, `federation` | `GET /notifications`, `GET /notifications/outbox` | Verified |
| `/admin` | `(product)/admin/page.tsx` | Redirects to `/admin/accounts` | `admin`, `federation` | N/A | Verified |
| `/admin/accounts` | `(product)/admin/accounts/page.tsx` | User account management, password reset, sign-out-everywhere | `admin`, `federation` | `GET/POST/PATCH /users` | Verified |
| `/admin/partnerships` | `(product)/admin/partnerships/page.tsx` | Partnership CRM pipeline, timeline events, onboarding | `admin` | `/partnerships/*` | Verified |
| `/admin/federations` | `(product)/admin/federations/page.tsx` | Federation CRUD, suspend/reactivate, logo upload | `admin` | `/federations/*` | Verified |
| `/admin/countries` | `(product)/admin/countries/page.tsx` | Supported countries CRUD, activation, flag upload | `admin` | `/countries/*` | Verified |
| `/admin/competitions` | `(product)/admin/competitions/page.tsx` | Competitions CRUD | `admin`, `federation` | `/competitions/*` | Verified |
| `/admin/teams` | `(product)/admin/teams/page.tsx` | Teams & stadiums CRUD + crests/photos | `admin`, `federation` | `/teams/*`, `/stadiums/*` | Verified |
| `/admin/grid` | `(product)/admin/grid/page.tsx` | Platform evaluation criteria & weights editor (sum=100) | `admin` | `GET/PUT /evaluation-criteria` | Verified |
| `/admin/audit` | `(product)/admin/audit/page.tsx` | Append-only audit log viewer with filters & cursor paging | `admin`, `federation` | `GET /audit` | Verified |
| `/me` | `me/page.tsx` | Referee personal space: designations, availability, earnings, docs, assessments, cases, courses, fitness | `referee` | `/me/*`, `/payments`, `/officials/:id/*`, `/courses`, `/cases` | Verified |
| `/me/convocation` | `me/convocation/page.tsx` | Printable official convocation (`?fixture=...`) | `referee` | `GET /me/convocations/:fixtureId` | Verified |
| `/me/slip` | `me/slip/page.tsx` | Printable payment slip (`?id=...`) | `referee` | `GET /me/payments/:id/slip` | Verified |
| `/me/notifications` | `me/notifications/page.tsx` | Referee notification inbox | `referee` | `/notifications/*` | Verified |
| `/reset-password` | `reset-password/page.tsx` | Password reset completion (`?token=...`) | Public | `POST /auth/reset` | Verified |

---

## 3. UX & Responsiveness Observations

- **Mobile Responsiveness:** Built with responsive Tailwind breakpoints (`max-sm:min-h-10`, `lg:hidden` card lists vs desktop tables, horizontal scroll containers `scroll-x`), and tested across desktop/mobile layouts.
- **Offline / Low-Bandwidth Considerations:**
  - `GET /api/v1/snapshot` loads all staff data in one request on login, reducing chattiness during navigation, **but** initial payload size grows linearly with match/assessment history.
  - No service worker or offline write queue; network errors surface a toast (`live.offline`).
- **Accessibility & Navigation:** Includes `CommandPalette.tsx` (`Cmd/Ctrl+K` quick jump), `LocaleToggle.tsx` (4 languages), and `ScopeSelect.tsx` (for `admin` multi-country filtering).
