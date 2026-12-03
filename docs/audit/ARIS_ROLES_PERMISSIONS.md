# ARIS — Authentication, Roles & Permissions Matrix

> **Sources:** `api/src/env.ts`, `api/src/middleware/auth.ts`, `api/src/lib/access.ts`, `api/src/routes/auth.ts`, `api/src/routes/users.ts`, `site/src/lib/roles.ts`, `site/src/components/auth/DataGate.tsx`.

---

## 1. Authentication & Session Mechanics

| Mechanism | Implementation Details | Code Reference |
| :--- | :--- | :--- |
| **Password Hashing** | PBKDF2-SHA256, `100,000` iterations, 16-byte random salt, constant-time comparison (`timingSafeEqual`). Unknown emails run `burnVerify()` to prevent timing enumeration. | `api/src/lib/crypto.ts:3-46` |
| **Password Policy** | 12–200 characters (`MIN_PASSWORD = 12`). Staff-created/reset passwords set `must_change_password = 1`, blocking all `/api/v1/*` routes except `/auth/*` with `403 password_change_required`. | `api/src/routes/auth.ts:15-20`, `api/src/index.ts:57-60` |
| **Session Tokens** | HS256 JWT (12-hour TTL = `43200s`) containing `{ sub, tv, jti, iat, exp }`. Algorithm is pinned to `HS256` on verify. | `api/src/lib/crypto.ts:50-92`, `api/src/routes/auth.ts:14` |
| **Transport** | `HttpOnly; SameSite=Lax; Path=/` cookie (`aris_session`, `Secure` on HTTPS) OR `Authorization: Bearer <token>`. | `api/src/middleware/auth.ts:76-78`, `api/src/routes/auth.ts:64-70` |
| **Per-Request Validation** | Every request queries `users`, `federations`, `countries`, and `revoked_tokens` (`SESSION_SQL`). Deactivating a user, suspending a federation, deactivating a country, changing `token_version`, or logging out (`jti` in `revoked_tokens`) revokes access immediately. | `api/src/middleware/auth.ts:34,42-47,83-85` |
| **CSRF Protection** | `sameOriginOnly` middleware rejects unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`) if `Origin` host != request host or `Sec-Fetch-Site` is not `same-origin`/`none`. | `api/src/middleware/security.ts:22-41` |
| **Brute-Force Throttling** | Login & Change-Password: 5 failures/email or 30/IP per 15 min (`429 Retry-After: 900`). Forgot/Reset: 3/email & 20/IP per 15 min (`auth_throttle`). Public Contact: 5/IP/hr & 300/day (`contact_throttle`). | `api/src/routes/auth.ts:23-25,149-151`, `api/src/routes/public.ts:112-113` |

---

## 2. Role Definitions

ARIS implements **4 roles** (`api/src/env.ts:28`). Note that legacy roles mentioned in general football orgs (`commission`, `observer`, `assessor`, `instructor`, `financial officer`, `league admin`) are **not separate RBAC roles** in ARIS:

| Role | Database Link | Scope & Authority |
| :--- | :--- | :--- |
| **`admin`** | None (`official_id = NULL`, `federation_id = NULL`) | Platform super-administrator. Full access across all countries, continental (`CAF`) competitions, partnerships, evaluation criteria, countries, federations, and cron triggers. |
| **`federation`** | `federation_id` -> `federations` (1 country) | National federation seat. Confined strictly to its own country (`user.country`). Cannot access continental (`CAF`) fixtures or foreign countries (foreign IDs return `404`). |
| **`referee`** | `official_id` -> `officials` | Official's self-service account (both referees and assistants). Accesses `/me/*`, own availability/conflicts/documents, and files match assessments **only** if designated `OBS` on that fixture. |
| **`tagger`** | `federation_id` -> `federations` (1 country) | Match-tagging specialist (`0017_tagging.sql`). Enforced centrally by `taggerMayReach()` (`api/src/lib/access.ts:22-29`): can only access `GET /matches`, `GET /matches/:id`, `GET /matches/event-types`, `POST/DELETE /matches/:id/decisions`, and `/notifications`. |

---

## 3. Detailed Role-Permission Matrix

| Resource / Action | `admin` | `federation` | `referee` | `tagger` | Backend Enforcement |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Countries** (`GET /countries`) | All (with `?all=1`) | Active only | Active only | `403` | `countries.ts:133-142` |
| **Countries** (`POST / PATCH / PUT flag`) | Yes | `403` | `403` | `403` | `requireRole("admin")` |
| **Federations** (`GET /federations`) | All | Own only | `403` | `403` | `staff` + `countryFilter` |
| **Federations** (`POST / PATCH / PUT logo`) | Yes | `403` | `403` | `403` | `requireRole("admin")` |
| **Partnerships** (`/partnerships/*`) | Full CRUD + Onboard | `403` | `403` | `403` | `requireRole("admin")` |
| **Users** (`GET /users`) | All | Own country referees + own fed seats | `403` | `403` | `staff` + `countryFilter` |
| **Users** (`POST /users`) | Any role | `referee` (own country) only | `403` | `403` | `users.ts:157-163` |
| **Users** (`PATCH / reset-password / sign-out`) | Any (guard: `last_admin`) | Own country `referee` (`name`, `locale`, `active`) | Self `sign-out`? (`403` on `/users`, uses `/auth/me`) | `403` | `users.ts:63-73,219-222` |
| **Competitions** (`GET`) | All (incl. `CAF`) | Own country | Designated comps only | `403` | `competitions.ts:21-30` |
| **Competitions** (`POST / PATCH / DELETE`) | All (incl. `CAF`) | Own country | `403` | `403` | `staff` + `assertCountry` |
| **Teams & Stadiums** (CRUD + Media) | All | Own country | `403` | `403` | `staff` + `assertCountry` |
| **Officials** (`GET /`, `POST /`) | All | Own country (auto-matricule) | `403` | `403` | `staff` + `countryFilter` |
| **Officials** (`GET /:id`, `PATCH /:id`) | All | Own country | Own file (`email`, `phone`, `city`, `region`, `interventionZones` only) | `403` | `officials.ts:198,211-214` |
| **Officials** (`DELETE /:id`) | Yes (if unused) | `403` | `403` | `403` | `requireRole("admin")` |
| **Availability & Conflicts** (`PUT/POST/DELETE`) | All | Own country | Own file (cannot delete past avail) | `403` | `officials.ts:364-468` |
| **Documents** (`GET`, `POST`, `DELETE`) | All | Own country | Own docs (delete only if `pending`) | `403` | `documents.ts:34-70` |
| **Documents** (`PATCH /:id/status`) | Yes | Own country | `403` | `403` | `staff` |
| **Fixtures & Designations** (CRUD, Autofill, Submit, Validate, Publish, Result) | All (incl. `CAF`) | Own country (excl. `CAF`) | `GET` own designated fixtures; `POST .../respond` own slot | `403` | `fixtures.ts`, `staff` |
| **Matches** (`GET /matches`, `GET /matches/:id`) | All | Own country | Refereed or `OBS` matches | Own country | `assessments.ts:82-137` |
| **Match Decisions** (`POST/DELETE .../decisions`) | All | Own country | `403` | Own country | `assessments.ts:156-196` |
| **Match Positioning** (`PUT .../officiating/:id`) | All | Own country | `403` | `403` | `officiating.ts:63` (`staff`) |
| **Evaluation Criteria** (`GET / PUT`) | `GET` + `PUT` | `GET` only (`403` on `PUT`) | `GET` only | `403` | `assessments.ts:55,65` |
| **Assessments** (`GET / POST / PATCH`) | All | Own country | Own published reports + `OBS` drafts | `403` | `assessments.ts:219-456` |
| **Assessments** (`POST /:id/publish`) | All | Own country | `403` | `403` | `staff` |
| **Assessment Comments** (`GET / POST`) | All | Own country (`response`) | Own published (`comment`/`contest`) | `403` | `self-service.ts:326-372` |
| **Dossiers** (`GET / POST`) | All | Own country | `403` | `403` | `staff` |
| **Fee Scales** (`GET / PUT / DELETE`) | All + Defaults | Own + read-only Defaults | `403` | `403` | `payments.ts:43-175` |
| **Payments** (`GET`, `POST /generate`, `PATCH`, `validate`, `pay`, `correction`, `receipts`, `resolve`, `cancel`) | All (incl. `CAF`) | Paying country (`fixtures.country_code`) | `GET` own payments; `POST /:id/contest` | `403` | `payments.ts:215-674` |
| **Advances** (`GET / POST / decide / settle`) | All | Own country | `GET` / `POST` own; `DELETE /me/advances/:id` | `403` | `payments.ts:682-825` |
| **Discipline** (Incidents, Cases, Appeals) | All | Own country | Report own absence/lateness; view own; file defence & appeal | `403` | `discipline.ts`, `self-service.ts` |
| **Licences & Fitness** | Full CRUD (`DELETE` admin only) | CRUD (no `DELETE /licences/:id`) | `GET /officials/:id/fitness` own | `403` | `training.ts:28-229` |
| **Courses** (`GET`, `POST`, `PATCH`, `DELETE`, `enrol`) | All | Own fed courses (`403` on platform-wide edit) | `GET` visible; self-enrol/unenrol | `403` | `training.ts:274-659` |
| **Reports** (`/reports/*`) | All | Own country | `403` | `403` | `reports.ts:12` (`staff`) |
| **Snapshot** (`GET /snapshot`) | All | Own country | `403` | `403` | `snapshot.ts:52` |
| **Audit Log & Outbox** | All (incl. `ip`, retry) | Own country (`ip = null`, read-only outbox) | `403` | `403` | `audit.ts:52-54`, `outbox.ts` |
| **Cron Trigger** (`POST /admin/run-jobs`) | Yes | `403` | `403` | `403` | `index.ts:104` |

---

## 4. Frontend vs. Backend Authorization Alignment

- **Backend is Authoritative:** Every route checks `currentUser(c)`, role guards (`staff`, `requireRole`), and country/owner scoping (`assertCountry`, `assertReadOfficial`, `taggerMayReach`).
- **Frontend Convenience Guards:**
  - `DataGate.tsx` (`site/src/components/auth/DataGate.tsx:28-75`) redirects `referee` -> `/me`, `tagger` -> `/decision-engine`, and `staff` -> `/`.
  - `nav-items.ts` hides admin-only links (`/federations`, `/admin/partnerships`, `/admin/federations`, `/admin/countries`, `/admin/grid`) from `federation` seats.
  - **Minor UX Gap:** If a `federation` seat navigates directly to `/admin/countries` or `/admin/grid` via URL, `DataGate` (`area="staff"`) renders the page shell, and the underlying API calls (`POST /countries`, `PUT /evaluation-criteria`) return `403` — backend security is intact, though page-level frontend role guards are not uniformly applied on individual admin sub-pages.
