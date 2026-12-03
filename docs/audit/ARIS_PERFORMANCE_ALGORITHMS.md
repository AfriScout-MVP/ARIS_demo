# ARIS — Performance, Designation, Ranking & Positioning Algorithms

> **Scope:** Exact formulas, weights, inputs, calculation locations, synthetic/mocked heuristics, and missing-data behaviors observed in `site/src/lib/core/engine.ts`, `api/src/routes/assessments.ts`, `api/src/routes/officiating.ts`, `site/src/lib/store/analytics.ts`, `site/src/app/(product)/heatmaps/page.tsx`, and `site/src/lib/copilot.ts`.

---

## 1. Designation Engine (`site/src/lib/core/engine.ts`)

Shared identically between browser (`site/src/lib/assignment.ts`) and Cloudflare Worker (`api/src/routes/fixtures.ts`, `api/src/domain/designations.ts`, `api/src/domain/engine-ctx.ts`).

### 1.1 Eligibility Blockers (`personalBlockers` & `candidatesForSlot`)

| Blocker ID | Type | Trigger Condition | Code Reference |
| :--- | :--- | :--- | :--- |
| `qualification` | **Hard** (non-overridable) | `entry.suspended === true`, OR `(role === "VAR" \|\| role === "AVAR") && entry.kind === "referee" && !entry.varQualified` | `engine.ts:70-73` |
| `neutrality` | **Hard** (non-overridable) | Continental (`CAF`) fixture and `entry.countryCode` is in `nationsOf(fixture)` | `engine.ts:128-130` |
| `duplicate` | **Hard** (non-overridable) | Official already holds another role on the same fixture | `engine.ts:76` |
| `double` | **Hard** (non-overridable) | Official already holds a non-empty slot on another non-cancelled/non-postponed fixture on the same local date | `engine.ts:77`, `engine-ctx.ts:375-377` |
| `unavailable` | **Soft** (overridable w/ reason >= 5 chars) | `availability(id, date) === "unavailable"` (or `officials.status === "unavailable"`) | `engine.ts:74`, `designations.ts:11,59-64` |
| `rest` | **Soft** (overridable w/ reason >= 5 chars) | `restDays(id, date) < 3` (days since last designated match in 14-day lookback; defaults to `14` if none) | `engine.ts:75`, `engine-ctx.ts:370-374` |
| `conflict` | **Soft** (overridable w/ reason >= 5 chars) | Declared `conflicts_of_interest` matches `fixture.home`, `fixture.away`, `fixture.countryCode`, `homeCode`, or `awayCode` | `engine.ts:78`, `engine-ctx.ts:379-386` |
| `pool` | **Soft** (overridable w/ reason >= 5 chars) | Domestic fixture: official is outside `fixture.countryCode` when `homeCanCover` is true (or outside `homeZone` when `zoneCanCover` is true). Automatically widens to `cover = true` if home federation / zone cannot cover the slot. | `engine.ts:104-127` |

### 1.2 Candidate Scoring Formula (`engine.ts:132-152`)

```text
score = round1(
    entry.rating * 0.52
  + entry.fitness * 0.18
  + min(rest, 10) * 1.4
  + (10 - min(travel, 10)) * 0.9
  + entry.trend * 0.6
  - frictionPenalty        // high: 6, medium: 2.5, low: 0
  - (cover ? 3 : 0)
)
```

- **Inputs & Caveats:**
  - `entry.rating`: `officials.rmcs_avg` (for assistants, `fitness` is hardcoded to `80` and `trend` to `0` in `engine-ctx.ts:310-313`).
  - `travel` (`travelHours`, `engine.ts:52-59`): **Synthetic heuristic.** Same country = `0.5`h; same CAF zone = `2.2 + (hashCode(from+to) % 20)/10`h; different zone = `5.4 + ((hashCode % 20)/10)*2`h. Does **not** use real city coordinates or flight/road distances.
  - `h2h` & `frictionRisk` (`engine.ts:134-135`): **Synthetic heuristic.** `h2h = entry.kind === "referee" ? hashCode(entry.id + fixture.home + fixture.away) % 7 : 0`; `high` if `>=5`, `medium` if `>=3`, else `low`. Does **not** query historical matches between the referee and those clubs.
  - **Sorting:** Fewest blockers first (`blockers.length` ascending), then `score` descending (`engine.ts:163-166`).
  - **Auto-fill (`POST /fixtures/autofill`):** Iterates scheduled fixtures and non-`OBS` empty/declined slots, picks `eligible[0]`, excludes anyone who declined that slot, and updates `DbEngineContext.place()` in-memory so subsequent slots respect rest/double-booking.

---

## 2. Observer Assessment & ARPS / RMCS Scoring (`api/src/routes/assessments.ts`)

### 2.1 Weighted Grid Mark (`weighted`, `assessments.ts:256-259`)
- Platform-wide `evaluation_criteria` weights must sum to `100` (`assessments.ts:61`).
- Each criterion is scored `0–10`.
- Formula:
  $$\text{overall} = \text{round}_1\left(\frac{\sum_{c \in \text{grid}} (\text{marks}[c.\text{key}] \text{ ?? } 0) \times c.\text{weight}}{100}\right)$$
- **Missing data:** Drafts allow partial marks (missing keys default to `0`); filing (`state = "filed"`) requires all grid criteria to be marked (`422 marks_incomplete`, `assessments.ts:265-266`).

### 2.2 Running Referee Metrics (`performanceStmts`, `assessments.ts:272-333`)
When an assessment is **filed** (or corrected by staff after filing):
- $x = \text{round}_1(\text{overall} \times 10)$ (converts `0–10` to `0–100`).
- `observedArps(x, analytics)`:
  - If `match_officiating.arps_for_match > 0`: $\text{round}_1((x + \text{arps\_for\_match}) / 2)$.
  - Else (`arps_for_match === 0`): $x$.
- **Exponential Moving Average (EMA, $\alpha = 0.1$):**
  - First observation (`rmcs_avg == 0` / `arps == 0`): sets `rmcs_avg = x`, `arps = observedArps`, `trend = 0`.
  - Subsequent observations:
    - `trend = round1(0.1 * x - 0.1 * rmcs_avg_prev)`
    - `rmcs_avg = round1(rmcs_avg_prev * 0.9 + x * 0.1)`
    - `arps = round1(arps_prev * 0.9 + observedArps * 0.1)`
  - Corrections (`previousOverall !== null`): shifts `rmcs_avg`, `arps`, and `trend` by $0.1 \times (\text{new} - \text{old})$, clamped to `[0, 100]`, so corrections do not double-count.
- **Note on `arps_for_match`:** `POST /fixtures/:id/result` initializes `match_officiating.arps_for_match = 0` (`fixtures.ts:1023`), and `PUT /matches/:id/officiating/:officialId` explicitly does **not** touch `arps_for_match` (`officiating.ts:90`). Thus, in live usage without an external tracking feed, `arps_for_match` remains `0` unless seeded, meaning `observedArps` equals the observer's `rmcs` (`x`).

---

## 3. Rankings, Comparisons & Radar (`site/src/lib/store/analytics.ts`)

| Metric / Feature | Formula / Logic | Missing Data & Edge Cases | Reference |
| :--- | :--- | :--- | :--- |
| **Rankings (`rankingsFor`)** | Filters `referees` by `codes` (selected scope) and sorts descending by `r.arps`. | Does **not** normalize by match count, competition weight, or category; unrated referees (`arps = 0`) appear at the bottom. | `analytics.ts:87-104` |
| **Category / Level Filter** | Client-side filter on `/rankings` (`all`, `CAF Elite`, `FIFA Listed`, `National D1`, `Regional`). | No backend ranking endpoint; no season/competition-specific ranking. | `rankings/page.tsx:29-34` |
| **Radar Profile (`deriveRadar`)** | Mean `0–10` mark per `evaluation_criteria` key across all **filed** assessments (computed in SQL by `GET /snapshot`). | Requires `reports >= 3` (`RADAR_MIN_REPORTS`) and `axes.length >= 3` (`RADAR_MIN_AXES`) to render a polygon; unmarked criteria are omitted. | `analytics.ts:52-60`, `snapshot.ts:130-145` |
| **Head-to-Head Comparison (`sharedAxes`)** | Intersects `axes` where both referees have `n > 0` and `reports >= 3`. | Never compares a mark against a blank; also compares `arps`, `rmcsAvg`, `varAccuracy`, `fitness`, `matches`, and `cardsPerMatch`. | `analytics.ts:63-67`, `compare/page.tsx:101-118` |
| **ARPS Trend (`arpsTrend`, `arpsDelta`)** | Monthly `AVG(arps)` for active non-retired referees with `arps > 0`, recorded daily by `runDaily` (`recordPerformanceHistory`). | `arpsDelta()` returns `last - prev` or `null` if `< 2` months exist. | `cron.ts:34-52`, `analytics.ts:70-73` |
| **Promotion Readiness (`progressionFor`)** | Hardcoded checklist for next level (`Regional -> National D1 -> FIFA Listed -> CAF Elite`): `arps >= 85`, both fitness tests `passed`, any `VAR Certification` licence row, `filed >= 3` assessments, `matches >= 80`. | **Informational UI only** — does not trigger or block promotions (`officials.grade` is edited manually by staff). Also checks existence of VAR licence row without checking `expires`. | `assessments.ts:39-51` |

---

## 4. Positioning, Heatmaps & Video Analysis

### 4.1 Data Acquisition Reality
- **Video Processing / Computer Vision:** **Not implemented.** There is no video upload, playback, frame extraction, or CV pipeline anywhere in `api/` or `site/`.
- **Tracking Feed:** **Not implemented.** `match_officiating` data (`heatPoints`, `physical`, `pressureTimeline`, `weather`) is **manually entered** via `PUT /api/v1/matches/:id/officiating/:officialId` (`officiating.ts:63-138`, `PositioningDialog.tsx`) or loaded from `api/seed/demo-data.ts`.

### 4.2 Coordinate Conventions & Synthetic Decision Placement
- **Pitch Dimensions:** `105 × 68` metres (`PITCH = { length: 105, width: 68 }`, `officiating.ts:23`, `Pitch.tsx:8-9`).
- **Heat Points:** Up to `1500` samples `{ x: 0..105, y: 0..68, intensity: 0..1 }` rendered with SVG Gaussian blur (`stdDeviation="3.1"`, `Pitch.tsx:27`).
- **Physical Metrics (manual input bounds):** `distanceKm` (`0..20`), `sprints` (`0..400` int), `topSpeed` (`0..45` km/h), `avgDistanceToBall` (`0..110` m), `diagonalAdherence` (`0..100` %).
- **Pressure Timeline:** Up to `140` points `{ minute: 0..130, pressure: 0..100 }` (unique per minute); `pressure_avg` is recomputed on save as the arithmetic mean rounded to 1 decimal (`officiating.ts:79`).
- **Decision Sight-Line Synthesis (`heatmaps/page.tsx:75-89`):** On the `/heatmaps` screen, decision locations are **not** stored coordinates; they are **synthesized on the client** from `d.minute` and `d.distance`:
  - `refX = 6 + ((d.minute * 1.9) % 92)`
  - `refY = corridorY(refX)` (`10 + (refX / 105) * 48`)
  - Incident `(x, y)` is offset from `(refX, refY)` along vector `(-0.416 * side * d.distance, +0.909 * side * d.distance)` clamped to `[2..103, 3..65]`.

---

## 5. Copilot (`/copilot`, `site/src/lib/copilot.ts`)

- **Not AI / LLM:** `ask()` is a **deterministic multilingual keyword matcher** (`fr`, `en`, `es`, `de`) over the in-memory snapshot store (`copilot.ts:1-10,85-427`).
- Supports 10 fixed query intents: appointment recommendation, expiring licences, weekend coverage gaps, failed fitness tests, declining form/trend, observer report status, calendar feed freshness, availability on a date, workload/idle officials, zone summaries, top referees, and named referee lookup. Returns `null` for unrecognized queries.
