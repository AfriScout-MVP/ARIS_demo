# ARIS — Future NAFCORA & External Interoperability Readiness

> **Constraint:** Zero integration code has been implemented. ARIS remains 100% standalone with no shared database, shared authentication, or runtime dependencies on NAFCORA or ScoutIQ.

---

## 1. Existing Schema Compatibility Foundation (`0019_scoutiq_compatibility.sql`)

ARIS already includes **two explicit compatibility layers** in its SQLite schema:
1. **`matches` table (`0006_matches.sql:3-33`):** Mirrors the AfriScout/ScoutIQ `matches` table (`league_id`, `season`, `matchday`, `home_team_id`, `away_team_id`, `match_date`, `venue`, `referee`, `home_score`, `away_score`, `score_source`, `status`, `attendance`, `weather_conditions`, `extra_data`), keeping ARIS-specific links (`fixture_id`, `referee_id`) beside them.
2. **Migration `0019_scoutiq_compatibility.sql`:** Renamed columns and added attributes across 10 core tables (`countries`, `federations`, `competitions`, `stadiums`, `teams`, `officials`, `users`, `fixtures`, `designations`, `match_decisions`) to align naming with ScoutIQ/AfriScout (`supported_countries`, `leagues`, `federation_stadiums`, `match_officials`, `federation_fixtures`, `fixture_assignments`, `match_events`).

---

## 2. Inbound Data Readiness (Receiving from NAFCORA)

| Exchange | Existing ARIS Endpoint | Existing Data Model | ID Compatibility & Gaps | Recommended Future Contract |
| :--- | :--- | :--- | :--- | :--- |
| **Country References** | `POST /countries`, `PATCH /countries/:code` (`admin`) | `countries` (`code` ISO-3 PK, `iso2`, `zone`, `currency`, `timezone`) | **High:** ISO 3166-1 alpha-3 PK matches standard federation codes. | `PUT /api/v1/integrations/nafcora/countries/:code` (idempotent upsert) |
| **Federation References** | `POST /federations`, `PATCH /federations/:id` (`admin`) | `federations` (`id`, `code` UNIQUE, `country` UNIQUE) | **Medium:** ARIS generates UUIDs; lacks `external_id` column. Match by `code` or `country`. | Add nullable `external_ref` or map via `code`/`country`. |
| **League / Competition & Season** | `POST /competitions`, `PATCH /competitions/:id` | `competitions` (`id`, `country`, `tier`, `season` `YYYY/YYYY`, `extra_data`) | **Medium:** ARIS binds `season` into `competitions` row (`id` slug/UUID). NAFCORA likely separates `league` and `season`. | `POST /api/v1/integrations/nafcora/competitions` mapping `(external_league_id, season)` -> `competitions.id` (or store in `extra_data` / mapping table). |
| **Club References** | `POST /teams`, `PATCH /teams/:id` | `teams` (`id`, `name`, `kind`, `country`, `uq_teams_name_country`, `extra_data`) | **Medium:** Unique on `(name NOCASE, country, kind)`; external ID not indexed. | Add `external_team_id` mapping table `integration_id_map(system, entity, external_id, aris_id)`. |
| **Stadium Information** | `POST /stadiums`, `PATCH /stadiums/:id` | `stadiums` (`id`, `name`, `city`, `country`, `address`, `uq_stadiums_name_city`) | **Medium:** Unique on `(name, city, country)`. | Upsert via `integration_id_map` or `(name, city, country)`. |
| **Match References & Schedules** | `POST /fixtures`, `PATCH /fixtures/:id` | `fixtures` (`id`, `competition_id`, `round_no`, `home_team_id`, `away_team_id`, `kickoff_at`, `match_id`) | **High:** `uq_fixtures_pairing (competition_id, round_no, home_team_id, away_team_id)` + `matches.extra_data`. | `PUT /api/v1/integrations/nafcora/fixtures/:externalId` |
| **Postponements & Cancellations** | `POST /fixtures/:id/postpone`, `POST /fixtures/:id/cancel` | `fixtures.status` (`scheduled \| played \| postponed \| cancelled`) | **High:** Business rules (keeping crew on postpone, releasing crew & cancelling unpaid lines on cancel) already exist. | Map external fixture ID -> `fixtures.id` and invoke existing `stopFixture` domain logic. |

---

## 3. Outbound Data Readiness (Providing to NAFCORA)

| Exchange | Existing ARIS Endpoint | Missing Endpoint / Gap | Data Sensitivity | Recommended Future Contract |
| :--- | :--- | :--- | :--- | :--- |
| **Confirmed Referee Appointments & Changes** | `GET /fixtures/:id`, `GET /fixtures/:id/convocations` | No **webhook** or event push on `fixture.publish` / `designation.replace` / `designation.decline`. | Low–Medium (names, roles, fixture) | Webhook `designation.published` / `designation.changed` + `GET /api/v1/integrations/nafcora/fixtures/:externalId/crew`. |
| **Referee Licence Status** | `GET /licences`, `GET /officials/:id` | No lightweight public/partner licence verification endpoint by `matricule` or `licence_no`. | Medium (PII if full file; status-only is low) | `GET /api/v1/integrations/nafcora/officials/:matricule/eligibility` (status, grade, active licences, `varQualified`, `suspended`). |
| **Authorized Match Report Info** | `GET /matches/:id`, `GET /dossiers/:id` | `GET /matches/:id` mixes internal analytics (`pressureAvg`, `heatPoints`) with official match data. | Medium–High | Scoped projection endpoint returning only score, crew, and authorized disciplinary/match events. |
| **Authorized Performance Summaries** | `GET /snapshot`, `GET /assessments` | No dedicated scoped summary endpoint; `assessments` are confidential unless `published = 1`. | **High (Confidential)** | Never expose raw unpublished observer notes; only opt-in aggregate/published summaries with explicit federation consent. |
| **Allowance Amounts & Payment Statuses** | `GET /payments`, `GET /reports/fees` | No partner-scoped payment status feed. | **High (Financial PII)** | `GET /api/v1/integrations/nafcora/fixtures/:externalId/payments` (summary totals & status only, or `service` scope). |

---

## 4. Non-Invasive External Identifier Mapping Strategy

To map NAFCORA IDs to ARIS IDs **without altering existing tables or breaking independence**:
1. Add a single additive mapping table:
   ```sql
   CREATE TABLE external_mappings (
     provider     TEXT NOT NULL,           -- e.g. 'nafcora'
     entity_type  TEXT NOT NULL,           -- 'country' | 'federation' | 'competition' | 'team' | 'stadium' | 'fixture' | 'official'
     external_id  TEXT NOT NULL,
     aris_id      TEXT NOT NULL,
     created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     PRIMARY KEY (provider, entity_type, external_id),
     UNIQUE (provider, entity_type, aris_id)
   );
   ```
2. **Why this preserves ARIS independence:**
   - All existing ARIS UUIDs/slugs, foreign keys, and routes remain 100% unchanged.
   - If NAFCORA is disconnected or absent, ARIS continues operating normally via manual/CSV/UI entry.
3. **Authentication & Middleware Gap for S2S:**
   - Currently, `api/src/middleware/security.ts:22-41` (`sameOriginOnly`) blocks cross-origin `POST/PUT/PATCH/DELETE` even with `Authorization: Bearer`.
   - Future S2S integration requires: (a) a `service_clients` / scoped API token or HMAC/mTLS auth path in `authenticate`, (b) bypassing `sameOriginOnly` when `viaCookie === false` and a valid service/Bearer credential is presented, and (c) an `integration_outbox` table for reliable outbound webhook delivery.
