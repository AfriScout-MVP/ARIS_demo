# ARIS — Database Schema & Data Model

> **Engine:** Cloudflare D1 (SQLite)  
> **Schema Source:** `api/migrations/0001_identity.sql` through `0019_scoutiq_compatibility.sql`  
> **Conventions:** Text IDs (slugs/UUIDs), UTC ISO-8601 timestamps (`YYYY-MM-DDTHH:MM:SS.sssZ`), ISO `YYYY-MM-DD` dates, `0/1` integer booleans, ISO 3166-1 alpha-3 country codes, integer money in whole currency units, and `Localized` JSON (`{"fr": "...", "en": "...", "es"?: "...", "de"?: "..."}`).

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    countries ||--o| federations : "has at most one"
    countries ||--o{ stadiums : "located in"
    countries ||--o{ teams : "belongs to"
    countries ||--o{ officials : "registered in"
    countries ||--o{ partnerships : "pipeline for"
    federations ||--o{ users : "has seats"
    federations ||--o{ competitions : "runs"
    federations ||--o{ fee_scales : "sets bareme"
    federations ||--o{ courses : "organizes"
    officials ||--o| users : "has account"
    officials ||--o{ documents : "uploads"
    officials ||--o{ conflicts_of_interest : "declares"
    officials ||--o{ availability : "declares"
    officials ||--o{ licences : "holds"
    officials ||--o| fitness_tests : "latest test"
    officials ||--o{ fitness_test_history : "all tests"
    officials ||--o{ course_enrolments : "enrols"
    officials ||--o{ incidents : "subject of"
    officials ||--o{ disciplinary_cases : "subject of"
    competitions ||--o{ fixtures : "contains"
    competitions ||--o{ matches : "league_id"
    competitions ||--o{ fee_scales : "overrides"
    teams ||--o{ fixtures : "home/away"
    teams ||--o{ matches : "home/away"
    stadiums ||--o{ fixtures : "hosted at"
    fixtures ||--o{ designations : "has crew slots"
    fixtures ||--o| matches : "played as"
    fixtures ||--o{ payments : "generates"
    fixtures ||--o{ advances : "linked to"
    matches ||--o| match_officiating : "analytics 1:1"
    matches ||--o{ match_decisions : "has decisions"
    matches ||--o{ assessments : "evaluated by"
    matches ||--o{ dossiers : "pack generated"
    assessments ||--o{ assessment_comments : "discussed in"
    disciplinary_cases ||--o| case_defences : "has defence"
    incidents ||--o{ disciplinary_cases : "escalates to"
    payments ||--o{ payment_corrections : "adjusted by"
    payments ||--o{ advances : "settles"
    users ||--o{ notifications : "receives"
    notifications ||--o{ notification_reads : "read/dismissed"
    notifications ||--o{ notification_outbox : "queued for delivery"
    partnerships ||--o{ partnership_events : "timeline"
```

---

## 2. Complete Table Inventory

### 2.1 Identity & Access (`0001`, `0012`, `0013`, `0017`, `0019`)

#### `users`
- **Purpose:** Platform user accounts across 4 roles (`admin`, `federation`, `referee`, `tagger`).
- **PK:** `id` (`TEXT`)
- **Columns (after `0017` & `0019` renames):**
  - `email` (`TEXT NOT NULL UNIQUE COLLATE NOCASE`)
  - `full_name` (`TEXT NOT NULL` — renamed from `name` in `0019`)
  - `role` (`TEXT NOT NULL`, CHECK `IN ('admin', 'federation', 'referee', 'tagger')`)
  - `official_id` (`TEXT REFERENCES officials(id) ON DELETE RESTRICT`)
  - `federation_id` (`TEXT REFERENCES federations(id) ON DELETE RESTRICT`)
  - `password_hash` (`TEXT NOT NULL` — `pbkdf2-sha256$100000$<salt>$<hash>`)
  - `preferred_language` (`TEXT NOT NULL DEFAULT 'fr'`, CHECK `IN ('fr','en','es','de')` — renamed from `locale` in `0019`)
  - `is_active` (`INTEGER NOT NULL DEFAULT 1`, CHECK `IN (0,1)` — renamed from `active` in `0019`)
  - `token_version` (`INTEGER NOT NULL DEFAULT 0` — bumped on password/role/active change or sign-out-everywhere)
  - `must_change_password` (`INTEGER NOT NULL DEFAULT 0`, CHECK `IN (0,1)`)
  - `phone_number` (`TEXT` — added `0019`, currently unused by routes)
  - `country` (`TEXT` — added `0019`)
  - `timezone` (`TEXT NOT NULL DEFAULT 'UTC'` — added `0019`)
  - `last_login_at` (`TEXT`), `created_at` (`TEXT`), `updated_at` (`TEXT`)
- **Constraints & Indexes:**
  - `CHECK ((role = 'referee') = (official_id IS NOT NULL))`
  - `CHECK ((role IN ('federation', 'tagger')) = (federation_id IS NOT NULL))`
  - `idx_users_federation` (`federation_id`), `uq_users_official` (`UNIQUE official_id`)

#### `login_attempts`
- **Purpose:** Sign-in and change-password rate-limiting log (5 failures/email, 30/IP per 15 min). Pruned daily (`at < -1 day`).
- **PK:** `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
- **Columns:** `email` (`NOCASE`), `ip`, `success` (`0|1`), `at`.
- **Index:** `idx_login_attempts_email_at (email, at)`.

#### `revoked_tokens` (`0012`)
- **Purpose:** Server-side JWT revocation list populated on `POST /auth/logout`. Pruned daily after `expires_at`.
- **PK:** `jti` (`TEXT`)
- **Columns:** `user_id` (`FK users ON DELETE CASCADE`), `expires_at` (`INTEGER` Unix seconds), `revoked_at`.
- **Index:** `idx_revoked_tokens_expires (expires_at)`.

#### `password_resets` (`0013`)
- **Purpose:** One-time SHA-256 hashed password reset tokens (60-min TTL, bound to `token_version`).
- **PK:** `token_hash` (`TEXT`)
- **Columns:** `user_id` (`FK users ON DELETE CASCADE`), `token_version`, `expires_at`, `used_at`, `ip`, `created_at`.
- **Index:** `idx_password_resets_user (user_id)`.

#### `auth_throttle` (`0013`)
- **Purpose:** Separate rate-limit log for `forgot` and `reset` endpoints.
- **PK:** `id` (`INTEGER AUTOINCREMENT`)
- **Columns:** `kind` (`'forgot'|'reset'`), `email`, `ip`, `at`.

---

### 2.2 Geography, Organizations & Teams (`0001`, `0003`, `0015`, `0019`)

#### `countries`
- **Purpose:** Supported and reference countries (CAF zones).
- **PK:** `code` (`TEXT`, CHECK `length(code) = 3 AND code = upper(code)`)
- **Columns:** `iso2` (`UNIQUE`), `name`, `name_fr`, `name_es`, `name_de`, `flag`, `flag_media_id` (`FK media_assets`), `zone` (`UNAF|UFOA-A|UFOA-B|UNIFFAC|CECAFA|COSAFA`), `capital`, `timezone`, `currency`, `is_active` (`0|1`, renamed from `active` in `0019`), `sync_source` (`COMET|League feed|Manual entry`), `sync_health`, `last_sync_hours`, `created_at`.

#### `federations`
- **Purpose:** National football federations (at most 1 per country).
- **PK:** `id` (`TEXT`)
- **Columns:** `code` (`UNIQUE NOCASE`), `name`, `country` (`UNIQUE FK countries(code) ON DELETE RESTRICT`), `status` (`'active'|'suspended'`), `logo_media_id` (`FK media_assets`), `agreement_reference`, `agreement_signed_at` (`0019`), `created_by` (`FK users`, `0019`), `created_at`, `updated_at` (`0019`).

#### `stadiums`
- **PK:** `id` (`TEXT`)
- **Columns:** `name`, `city`, `country` (`FK countries`), `capacity` (`> 0`), `photo_media_id` (`0015`, `FK media_assets`), `federation_id` (`0019`, `FK federations`), `address` (`0019`), `created_at`, `updated_at` (`0019`).
- **Index:** `uq_stadiums_name_city (name NOCASE, city NOCASE, country)`.

#### `teams`
- **PK:** `id` (`TEXT`)
- **Columns:** `name`, `short_name`, `kind` (`'club'|'national'`), `country` (`FK countries`), `city`, `stadium_id` (`FK stadiums`), `logo_media_id` (`FK media_assets`), `league_id` (`0019`, `FK competitions`), `extra_data` (`0019`), `created_at`, `updated_at` (`0019`).
- **Indexes:** `uq_teams_name_country (name NOCASE, country, kind)`, `idx_teams_country`.

#### `competitions`
- **PK:** `id` (`TEXT`)
- **Columns:** `country` (`TEXT`, renamed from `country_code` in `0019`; `'CAF'` or ISO-3), `name`, `short_name`, `tier` (`'d1'|'d2'|'cup'|'continental'`), `gender` (`'M'|'W'`), `season` (`GLOB '[0-9][0-9][0-9][0-9]/[0-9][0-9][0-9][0-9]'`), `matchdays` (`>=1`), `current_matchday` (`>=0`), `var_enabled` (`0|1`), `weight` (`REAL`), `is_active` (`0|1`), `federation_id` (`0019`), `level` (`0019`), `extra_data` (`0019`), `created_at` (`0019`), `updated_at` (`0019`).

---

### 2.3 Media & Officials (`0002`, `0004`, `0019`)

#### `media_assets`
- **PK:** `id` (`TEXT`)
- **Columns:** `kind` (`flag|crest|logo|photo|document|receipt|stadium|other`), `visibility` (`public|private`), `r2_key` (`UNIQUE`), `filename`, `content_type` (`image/png|image/jpeg|image/webp|image/svg+xml|application/pdf`), `size` (`1..8388608`), `sha256` (`length=64`), `owner_type`, `owner_id`, `uploaded_by` (`FK users`), `created_at`.
- **Security Constraint:** `CHECK (content_type <> 'image/svg+xml' OR uploaded_by IS NULL)` — prevents user-uploaded SVGs.

#### `officials`
- **PK:** `id` (`TEXT`)
- **Columns (with `0019` renames):** `official_type` (`'referee'|'assistant'`), `matricule` (`UNIQUE`), `licence_number` (`UNIQUE`), `full_name`, `initials`, `country_code` (`FK countries`), `federation_id` (`0019`), `affiliated_team_id` (`0019`), `nationality`, `birth_date`, `city`, `region`, `league`, `intervention_zones` (JSON), `disciplines` (JSON), `email`, `phone`, `photo_media_id` (`FK media_assets`), `grade` (`'CAF Elite'|'FIFA Listed'|'National D1'|'Regional'`), `status` (`'active'|'suspended'|'training'|'elite-pool'|'unavailable'|'retired'`), `status_before_suspension`, `var_qualified` (`0|1`), `years_active`, `arps` (`REAL`), `rmcs_avg` (`REAL`), `fitness` (`INTEGER`), `matches` (`INTEGER`), `yellow_cards`, `red_cards`, `var_accuracy`, `trend`, `bio` (JSON), `licence_expires_on` (`0019`), `suspended_until` (`0019`), `created_at`, `updated_at`.

#### `documents`
- **PK:** `id` (`TEXT`)
- **Columns:** `official_id` (`FK officials ON DELETE CASCADE`), `kind` (`licence|identity|medical|certificate|attestation|receipt|photo|other`), `media_id` (`UNIQUE FK media_assets`), `status` (`pending|verified|rejected`), `expires_on`, `payment_id`, `uploaded_by` (`FK users`), `created_at`.

#### `conflicts_of_interest`
- **PK:** `id` (`TEXT`)
- **Columns:** `official_id` (`FK officials ON DELETE CASCADE`), `kind` (`club|team|country`), `subject`, `note`, `declared_at`.
- **Constraint:** `UNIQUE (official_id, kind, subject)`.

#### `availability`
- **PK:** `(official_id, date)`
- **Columns:** `official_id` (`FK officials ON DELETE CASCADE`), `date`, `state` (`unavailable|travelling|resting`), `reason` (`leave|work|injury|other`), `note`, `declared_by`, `declared_at`.

---

### 2.4 Fixtures, Designations & Matches (`0005`, `0006`, `0017`, `0019`)

#### `fixtures`
- **PK:** `id` (`TEXT`)
- **Columns:** `country_code`, `competition_id` (`FK competitions`), `round_no`, `round_label`, `home_team_id` (`FK teams`), `away_team_id` (`FK teams`), `stadium_id` (`FK stadiums`), `kickoff_at` (UTC ISO), `date` (`VIRTUAL` `substr(kickoff_at,1,10)`), `importance` (`0..100`), `risk` (`low|medium|high`), `status` (`scheduled|played|postponed|cancelled`), `designation_status` (`draft|awaiting_confirmation|validated|published`), `validated_by`, `validated_at`, `published_at`, `federation_id` (`0019`), `match_id` (`0019`), `created_at`, `updated_at` (`0019`).
- **Constraints:** `CHECK (home_team_id <> away_team_id)`, `uq_fixtures_pairing (competition_id, round_no, home_team_id, away_team_id)`.

#### `designations`
- **PK:** `(fixture_id, role)`
- **Columns:** `fixture_id` (`FK fixtures ON DELETE CASCADE`), `role` (`R|AR1|AR2|FOURTH|VAR|AVAR|OBS`), `official_id` (`FK officials`), `state` (`confirmed|pending|declined|empty`), `version` (`INTEGER` optimistic concurrency), `updated_by`, `updated_at`, `convoked_at` (`0019`), `responded_at` (`0019`), `decline_reason` (`0019`), `override_note` (`0019`).
- **Constraints:** `CHECK ((official_id IS NULL) = (state = 'empty'))`, `uq_designations_one_role (fixture_id, official_id)`.

#### `designation_history` (Append-Only)
- **PK:** `id` (`INTEGER AUTOINCREMENT`)
- **Columns:** `fixture_id`, `role`, `action` (`assign|clear|confirm|accept|decline|replace|autofill|validate|publish|revert`), `from_official_id`, `to_official_id`, `from_state`, `to_state`, `actor_user_id`, `actor_kind` (`user|engine|system`), `reason`, `engine_reason` (JSON), `run_id`, `at`.
- **Triggers:** `designation_history_no_update`, `designation_history_no_delete`.

#### `matches`
- **PK:** `id` (`TEXT`)
- **Columns:** `league_id` (`FK competitions`), `season`, `matchday`, `home_team_id` (`FK teams`), `away_team_id` (`FK teams`), `match_date`, `venue`, `referee`, `home_score`, `away_score`, `score_source` (`official|tagged`), `status` (`scheduled|live|finished|postponed|cancelled`), `attendance`, `weather_conditions` (JSON), `extra_data` (JSON), `fixture_id` (`UNIQUE FK fixtures`), `referee_id` (`FK officials`), `created_at`, `updated_at`.
- **Constraint:** `uq_matches_fixture_per_day (home_team_id, away_team_id, substr(match_date,1,10))`.

#### `match_officiating`
- **PK:** `match_id` (`FK matches ON DELETE CASCADE`)
- **Columns:** `arps_for_match` (`REAL`), `rmcs` (`REAL`), `pressure_avg` (`REAL`), `physical` (JSON), `pressure_timeline` (JSON), `heat_points` (JSON `[{x,y,intensity}]`).

#### `match_decisions` (`0006`, `0017`, `0019`)
- **PK:** `id` (`TEXT`)
- **Columns:** `match_id` (`FK matches ON DELETE CASCADE`), `minute`, `event_type` (`penalty_decision|card|offside_call|foul_advantage|var_review|misconduct_dissent|goal_validation`), `subevent`, `outcome`, `description` (JSON), `initial_call` (`given|not-given`), `var_review` (`0|1`), `final_call` (`confirmed|overturned`), `confidence`, `pressure_index`, `distance`, `players` (JSON), `created_by_user_id` (`FK users`), `last_modified_by_user_id` (`0019`), `last_modified_at` (`0019`).

---

### 2.5 Finance, Evaluation, Discipline, Training, Notifications & Partnerships

| Table | PK | Key FKs & Constraints | Lifecycle / Notes |
| :--- | :--- | :--- | :--- |
| `fee_scales` (`0007`, `0015`) | `id` | `competition_id`, `federation_id`, `UNIQUE (IFNULL(federation_id,''), tier, role, IFNULL(competition_id,''), effective_from)` | Dated barèmes; `NULL` federation = platform default. |
| `payments` (`0007`) | `id` | `fixture_id`, `official_id`, `UNIQUE (fixture_id, role)`, `total` (`VIRTUAL`), `CHECK (status <> 'paid' OR (presence_confirmed=1 AND match_validated=1 AND expenses_verified=1 AND paid_at IS NOT NULL))` | `due -> validated -> paid`, or `contested`, `cancelled`. |
| `payment_corrections` (`0015`) | `id` | `payment_id` (`FK payments`), `delta <> 0`, `length(reason) >= 3` | **Append-only** via `NO UPDATE/DELETE` triggers. |
| `advances` (`0007`, `0015`) | `id` | `official_id`, `fixture_id`, `payment_id` (`FK payments`) | `requested -> approved -> paid -> settled` or `rejected`. |
| `evaluation_criteria` (`0008`) | `key` | `weight BETWEEN 0 AND 100` | Global platform evaluation grid (weights sum to 100 in API). |
| `assessments` (`0008`) | `id` | `match_id`, `referee_id`, `observer_id`, `UNIQUE (match_id, observer_id)` | `draft -> filed` (or `overdue`). Confidential until `published = 1`. |
| `assessment_comments` (`0014`) | `id` | `assessment_id`, `author_user_id`, `CHECK ((kind = 'response') = (author_role <> 'referee'))` | Referee `comment`/`contest` and staff `response`. |
| `dossiers` (`0008`, `0016`) | `id` | `match_id`, `generated_by` | Post-match report pack metadata + `sections` JSON. |
| `performance_history` (`0008`) | `(month, country_code)` | `month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'` | Monthly average ARPS snapshot written by `runDaily`. |
| `incidents` (`0009`, `0015`) | `id` | `official_id`, `fixture_id`, `reported_by` | `open -> reviewing -> closed`. |
| `disciplinary_cases` (`0009`, `0015`) | `id` | `official_id`, `incident_id`, `CHECK` on suspension requiring `decision_ref`, `suspension_from`, `suspension_to >= suspension_from` | `opened -> hearing_scheduled -> decided -> appealed -> decided -> closed`. |
| `case_defences` (`0014`) | `case_id` | `case_id` (`FK disciplinary_cases`), `filed_by` | Official's written defence statement. |
| `licences` (`0009`) | `id` | `official_id`, `CHECK (expires >= issued)` | 5 kinds; `VAR Certification` drives `officials.var_qualified`. |
| `fitness_tests` (`0009`) | `official_id` | `official_id` (`FK officials`) | Latest physical test per official. |
| `fitness_test_history` (`0014`) | `id` | `official_id` (`FK officials`) | Full historical log of all physical tests. |
| `courses` (`0009`, `0014`) | `id` | `federation_id` (`NULL` = platform-wide) | `course`, `exam`, `camp`; soft-closed via `closed_at`. |
| `course_enrolments` (`0009`, `0014`) | `(course_id, official_id)` | `course_id`, `official_id`, `exam_score 0..100` | `enrolled -> completed | failed`. |
| `notifications` (`0010`) | `id` | `user_id`, `country_code`, `dedupe_key UNIQUE`, `CHECK ((user_id IS NULL) <> (audience_role IS NULL))` | Targeted to 1 user or 1 role (+ optional country). |
| `notification_reads` (`0010`, `0013`) | `(notification_id, user_id)` | `dismissed` (`0|1`) | Tracks read and per-user dismissal. |
| `notification_outbox` (`0010`, `0013`) | `id` | `notification_id`, `user_id`, `CHECK (notification_id IS NOT NULL OR subject IS NOT NULL)` | `queued -> sent | failed -> dead` (max 6 attempts). |
| `audit_log` (`0010`) | `id` | `actor_user_id`, `country_code` | **Append-only** via `NO UPDATE/DELETE` triggers. |
| `partnerships` (`0011`, `0016`) | `id` | `country`, `federation_id`, `uq_partnerships_open_country` | Admin-only CRM pipeline (`prospect` -> `onboarded` / `declined`). |
| `partnership_events` (`0011`) | `id` | `partnership_id` | **Append-only** (`NO UPDATE` trigger). |
| `contact_throttle` (`0016`) | `id` | `ip_hash`, `at` | Rate-limits `POST /public/contact`. |
