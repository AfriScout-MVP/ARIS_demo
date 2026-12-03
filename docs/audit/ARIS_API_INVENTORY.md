# ARIS — Complete Existing API Documentation & Inventory

> **Architecture:** REST JSON API (Hono 4 on Cloudflare Workers)  
> **Base Path:** `/api/v1` (plus liveness `GET /api/health`)  
> **OpenAPI / Swagger:** **None** exists in the repository (documented manually in `api/docs/api-contract.md`; see `docs/audit/ARIS_OPENAPI_SPEC.yaml` for the audit-generated OpenAPI 3.1 spec).  
> **Auth:** `aris_session` `HttpOnly; SameSite=Lax` cookie OR `Authorization: Bearer <HS256 JWT>` (12h TTL).  
> **CSRF:** All unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`) require same-origin (`Origin` or `Sec-Fetch-Site`).  
> **Error Format:** `{ "error": { "code": string, "message": string, "details"?: unknown } }`.  
> **Cross-Tenant Rule:** Federation seats and taggers receive `404` (not `403`) on foreign-country resources.

---

## 1. Health & Public Endpoints (No Auth Required)

| Method | Path | Purpose | Status Codes | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Liveness + D1 `SELECT 1` check | `200` | `api/src/index.ts:43-46` |
| `GET` | `/api/v1/public/summary` | Active countries, headline counts, 7-day federation activity counts (`Cache-Control: public, max-age=300`) | `200` | `api/src/routes/public.ts:32-96` |
| `GET` | `/api/v1/public/countries` | All countries (active & inactive) for contact form (`max-age=3600`) | `200` | `api/src/routes/public.ts:99-105` |
| `POST` | `/api/v1/public/contact` | Public demo/contact form -> creates `prospect` partnership or logs `email` event (honeypot + 5/IP/hr, 300/day throttle) | `202`, `422`, `429` | `api/src/routes/public.ts:157-241` |
| `GET` | `/api/v1/media/:id` | Streams R2 media object (`public` unauthenticated; `private` requires session + `canReadAsset`, `401`/`404`) | `200`, `304`, `401`, `404` | `api/src/routes/media.ts:13-21` |

---

## 2. Authentication (`/api/v1/auth`)

| Method | Path | Auth / Role | Request / Query | Response / Codes | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public (throttled 5/email, 30/IP / 15m) | `{ email, password }` | `200 { token, user }` (+ cookie), `401`, `422`, `429` | `auth.ts:31-72` |
| `POST` | `/api/v1/auth/logout` | Optional session | — | `200 { ok: true }` (revokes `jti`, clears cookie) | `auth.ts:77-89` |
| `GET` | `/api/v1/auth/me` | Any signed-in | — | `200 { user }` (`401` if unauthenticated) | `auth.ts:91` |
| `PATCH` | `/api/v1/auth/me` | Any signed-in | `{ locale?, name? }` | `200 { user }`, `422` | `auth.ts:99-109` |
| `POST` | `/api/v1/auth/change-password` | Any signed-in (allowed when `mustChangePassword=true`) | `{ currentPassword, newPassword }` | `200 { ok: true, signedOut: true }`, `403`, `422`, `429` | `auth.ts:113-143` |
| `POST` | `/api/v1/auth/forgot` | Public (throttled 3/email, 20/IP / 15m) | `{ email }` | `202 { ok: true, message }`, `422`, `429` | `auth.ts:175-214` |
| `POST` | `/api/v1/auth/reset` | Public (throttled 20 fail/IP / 15m) | `{ token, password }` | `200 { ok: true }`, `400`, `422`, `429` | `auth.ts:223-276` |

---

## 3. Users, Countries, Federations & Partnerships

| Method | Path | Roles | Purpose | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users` | `admin`, `federation` | List users (`?role=&q=&country=&limit=&offset=`) | `users.ts:83-100` |
| `GET` | `/api/v1/users/:id` | `admin`, `federation` | Get user (`404` out of scope) | `users.ts:143-148` |
| `POST` | `/api/v1/users` | `admin` (any), `federation` (`referee` only) | Create account (`mustChangePassword=1`) -> `201` | `users.ts:150-189` |
| `PATCH` | `/api/v1/users/:id` | `admin` (any), `federation` (referee `name/locale/active`) | Update account (`last_admin` guard -> `409`) | `users.ts:208-262` |
| `POST` | `/api/v1/users/:id/reset-password` | `admin`, `federation` (referee) | Staff password reset (`mustChangePassword=1`) | `users.ts:264-279` |
| `POST` | `/api/v1/users/:id/sign-out` | `admin`, `federation` (referee), self | Bump `token_version` (revoke all sessions) | `users.ts:284-296` |
| `GET` | `/api/v1/countries` | `admin`, `federation`, `referee` | List active countries (`?all=1` admin only) | `countries.ts:133-142` |
| `POST` | `/api/v1/countries` | `admin` | Add supported country (+ optional federation) -> `201` | `countries.ts:144-178` |
| `PATCH` | `/api/v1/countries/:code` | `admin` | Update country / activate / deactivate | `countries.ts:180-219` |
| `PUT` | `/api/v1/countries/:code/flag` | `admin` | Upload flag image (multipart `file`) | `countries.ts:221-241` |
| `GET` | `/api/v1/federations` | `admin`, `federation` | List federations (scoped) | `federations.ts:47-51` |
| `POST` | `/api/v1/federations` | `admin` | Create federation for active country -> `201` | `federations.ts:53-86` |
| `PATCH` | `/api/v1/federations/:id` | `admin` | Update / suspend / reactivate federation | `federations.ts:88-126` |
| `PUT` | `/api/v1/federations/:id/logo` | `admin` | Upload federation logo (multipart `file`) | `federations.ts:128-149` |
| `GET` | `/api/v1/partnerships` | `admin` | List partnership pipeline (`?stage=&q=&owner=`) | `partnerships.ts:99-120` |
| `POST` | `/api/v1/partnerships` | `admin` | Create prospect -> `201` | `partnerships.ts:138-174` |
| `GET` | `/api/v1/partnerships/:id` | `admin` | Get partnership + timeline events + allowed moves | `partnerships.ts:176-189` |
| `PATCH` | `/api/v1/partnerships/:id` | `admin` | Update open partnership | `partnerships.ts:211-231` |
| `POST` | `/api/v1/partnerships/:id/stage` | `admin` | Transition stage (`409 bad_transition`) | `partnerships.ts:241-274` |
| `POST` | `/api/v1/partnerships/:id/events` | `admin` | Log note/call/email/meeting -> `201` | `partnerships.ts:285-306` |
| `POST` | `/api/v1/partnerships/:id/onboard` | `admin` | Atomic activate country + create federation + seat -> `201` | `partnerships.ts:325-374` |
| `POST` | `/api/v1/partnerships/:id/reopen` | `admin` | Reopen declined/onboarded partnership | `partnerships.ts:386-410` |
| `DELETE` | `/api/v1/partnerships/:id` | `admin` | Delete partnership & events | `partnerships.ts:413-431` |

---

## 4. Competitions, Teams, Stadiums & Officials

| Method | Path | Roles | Purpose | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/competitions` | `admin`, `federation`, `referee` | List competitions (`?country=&active=`) | `competitions.ts:86-99` |
| `GET` | `/api/v1/competitions/:id` | `admin`, `federation`, `referee` | Get competition | `competitions.ts:116` |
| `POST` | `/api/v1/competitions` | `admin`, `federation` | Create competition (`CAF` = admin only) -> `201` | `competitions.ts:134-173` |
| `PATCH` | `/api/v1/competitions/:id` | `admin`, `federation` | Update competition | `competitions.ts:188-224` |
| `DELETE` | `/api/v1/competitions/:id` | `admin`, `federation` | Delete unused competition (`409 in_use` if referenced) | `competitions.ts:228-248` |
| `GET/POST` | `/api/v1/teams` | `admin`, `federation` | List (`?country=&kind=&q=&limit=&offset=`) / Create team | `teams.ts:68-129` |
| `GET/PATCH/DELETE` | `/api/v1/teams/:id` | `admin`, `federation` | Get / Update / Delete unused team (`409 in_use`) | `teams.ts:88-206` |
| `PUT` | `/api/v1/teams/:id/logo` | `admin`, `federation` | Upload team crest | `teams.ts:160-181` |
| `GET/POST` | `/api/v1/stadiums` | `admin`, `federation` | List (`?country=&q=&limit=&offset=`) / Create stadium | `teams.ts:232-323` |
| `GET/PATCH/DELETE` | `/api/v1/stadiums/:id` | `admin`, `federation` | Get / Update / Delete unused stadium | `teams.ts:251-370` |
| `PUT/DELETE` | `/api/v1/stadiums/:id/photo` | `admin`, `federation` | Upload / Delete stadium photo | `teams.ts:261-297` |
| `GET/POST` | `/api/v1/officials` | `admin`, `federation` | List (`?kind=&country=&status=&q=&limit=&offset=`) / Register official | `officials.ts:42-146` |
| `GET/PATCH` | `/api/v1/officials/:id` | `admin`, `federation`, `referee` (own) | Read full file / Update (`referee` limited to 5 contact fields) | `officials.ts:148-256` |
| `DELETE` | `/api/v1/officials/:id` | `admin` | Hard-delete unused official (`409 in_use`) | `official-removal.ts:16-47` |
| `POST` | `/api/v1/officials/:id/documents` | `admin`, `federation`, `referee` (own) | Upload document or photo -> `201` | `officials.ts:264-298` |
| `GET` | `/api/v1/officials/:id/photo` | `admin`, `federation`, `referee` (own) | Redirect `302` to `/api/v1/media/:id` | `officials.ts:301-309` |
| `GET/PUT` | `/api/v1/officials/:id/availability` | `admin`, `federation`, `referee` (own) | Get range / Declare unavailable/travelling/resting | `officials.ts:343-408` |
| `DELETE` | `/api/v1/officials/:id/availability/:date` | `admin`, `federation`, `referee` (own, `>=today`) | Withdraw declared day | `officials.ts:410-426` |
| `POST` | `/api/v1/officials/:id/conflicts` | `admin`, `federation`, `referee` (own) | Declare club/team/country conflict -> `201` | `officials.ts:430-452` |
| `DELETE` | `/api/v1/officials/:id/conflicts/:conflictId` | `admin`, `federation`, `referee` (own) | Remove conflict | `officials.ts:455-468` |
| `GET` | `/api/v1/officials/:id/fitness` | `admin`, `federation`, `referee` (own) | Paged fitness test history (`?limit=&offset=`) | `training.ts:192-229` |
| `GET` | `/api/v1/documents/:id` | `admin`, `federation`, `referee` (own) | Download document attachment | `documents.ts:34-37` |
| `PATCH` | `/api/v1/documents/:id/status` | `admin`, `federation` | Verify / reject / pending document | `documents.ts:39-59` |
| `DELETE` | `/api/v1/documents/:id` | `admin`, `federation`, `referee` (own `pending`) | Delete document | `documents.ts:61-70` |

---

## 5. Fixtures, Designations, Matches, Positioning & Assessments

| Method | Path | Roles | Purpose | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/fixtures` | `admin`, `federation`, `referee` | Keyset-paged fixtures (`?from=&to=&country=&competition=&status=&limit=&cursor=`) | `fixtures.ts:157-178` |
| `POST` | `/api/v1/fixtures` | `admin`, `federation` | Create fixture + crew slots -> `201` | `fixtures.ts:201-268` |
| `POST` | `/api/v1/fixtures/autofill` | `admin`, `federation` | Auto-assign eligible officials (<=150 fixtures) | `fixtures.ts:285-362` |
| `POST` | `/api/v1/fixtures/autofill/undo` | `admin`, `federation` | Revert untouched slots from `runId` | `fixtures.ts:364-401` |
| `GET/PATCH/DELETE` | `/api/v1/fixtures/:id` | `admin`, `federation` (`GET` also `referee`) | Read / Update / Delete draft fixture | `fixtures.ts:407-689` |
| `POST` | `/api/v1/fixtures/:id/postpone` | `admin`, `federation` | Postpone fixture (keeps crew) | `fixtures.ts:605` |
| `POST` | `/api/v1/fixtures/:id/cancel` | `admin`, `federation` | Cancel fixture (releases crew, cancels unpaid payments) | `fixtures.ts:606` |
| `POST` | `/api/v1/fixtures/:id/unpublish` | `admin`, `federation` | Revert `designation_status` to `draft` | `fixtures.ts:609-646` |
| `GET` | `/api/v1/fixtures/:id/candidates` | `admin`, `federation` | Ranked candidates + blockers for `?role=` | `fixtures.ts:691-703` |
| `GET` | `/api/v1/fixtures/:id/history` | `admin`, `federation` | Designation history + fixture audit events | `fixtures.ts:705-727` |
| `PUT/DELETE` | `/api/v1/fixtures/:id/designations/:role` | `admin`, `federation` | Assign/replace (with `override`/`reason`/`expectedVersion`) or clear slot | `fixtures.ts:741-835` |
| `POST` | `/api/v1/fixtures/:id/designations/:role/respond` | `admin`, `federation`, `referee` (own slot) | Accept or decline designation | `fixtures.ts:841-883` |
| `POST` | `/api/v1/fixtures/:id/designations/confirm-all` | `admin`, `federation` | Confirm all pending slots | `fixtures.ts:885-896` |
| `POST` | `/api/v1/fixtures/:id/submit` | `admin`, `federation` | `draft -> awaiting_confirmation` | `fixtures.ts:902-916` |
| `POST` | `/api/v1/fixtures/:id/validate` | `admin`, `federation` | `awaiting_confirmation -> validated` | `fixtures.ts:918-932` |
| `POST` | `/api/v1/fixtures/:id/publish` | `admin`, `federation` | `validated -> published` + convocation notices | `fixtures.ts:934-960` |
| `GET` | `/api/v1/fixtures/:id/convocations` | `admin`, `federation` | Get published crew contact sheet | `fixtures.ts:962-981` |
| `POST/PATCH` | `/api/v1/fixtures/:id/result` | `admin`, `federation` | Record (`201`) or correct match score/attendance | `fixtures.ts:998-1088` |
| `GET` | `/api/v1/matches` | `admin`, `federation`, `referee`, `tagger` | List played matches | `assessments.ts:82-109` |
| `GET` | `/api/v1/matches/event-types` | All signed-in | Referee decision taxonomy (`event_type -> sub_event -> outcome`) | `assessments.ts:114-117` |
| `GET` | `/api/v1/matches/:id` | `admin`, `federation`, `referee` (own/OBS), `tagger` | Match details + heatPoints + decisions | `assessments.ts:119-137` |
| `POST` | `/api/v1/matches/:id/decisions` | `admin`, `federation`, `tagger` | Log referee decision -> `201` | `assessments.ts:156-177` |
| `DELETE` | `/api/v1/matches/:id/decisions/:decisionId` | `admin`, `federation`, `tagger` | Remove decision | `assessments.ts:180-196` |
| `PUT` | `/api/v1/matches/:id/officiating/:officialId` | `admin`, `federation` | Record `heatPoints`, `physical`, `pressureTimeline`, `weather` | `officiating.ts:63-138` |
| `GET/PUT` | `/api/v1/evaluation-criteria` | `GET` all non-tagger; `PUT` `admin` | Read or replace evaluation grid (weights sum = 100) | `assessments.ts:55-76` |
| `GET/POST` | `/api/v1/assessments` | `admin`, `federation`, `referee` (`OBS` / own published) | List or create/file observer report -> `201` | `assessments.ts:219-412` |
| `PATCH` | `/api/v1/assessments/:id` | `admin`, `federation`, `referee` (`OBS` draft) | Edit or file assessment | `assessments.ts:422-456` |
| `POST` | `/api/v1/assessments/:id/publish` | `admin`, `federation` | Release filed report to referee | `assessments.ts:459-478` |
| `GET/POST` | `/api/v1/assessments/:id/comments` | `admin`, `federation`, `referee` (own published) | Read/post comment, contest, or staff response | `self-service.ts:326-372` |
| `GET` | `/api/v1/assessment-comments` | `admin`, `federation` | Staff inbox (`?status=awaiting\|all`) | `self-service.ts:375-394` |
| `GET/POST` | `/api/v1/dossiers` | `admin`, `federation` | List or create match dossier -> `201` | `assessments.ts:487-584` |
| `GET` | `/api/v1/dossiers/:id` | `admin`, `federation` | Full printable dossier payload | `assessments.ts:504-560` |

---

## 6. Finance, Discipline, Training, Self-Service, Reports & Operations

| Method | Path | Roles | Purpose | Source |
| :--- | :--- | :--- | :--- | :--- |
| `GET/PUT` | `/api/v1/fee-scales` | `admin`, `federation` | List or upsert dated fee scale | `payments.ts:43-148` |
| `DELETE` | `/api/v1/fee-scales/:id` | `admin`, `federation` | Delete future-dated scale | `payments.ts:152-175` |
| `GET` | `/api/v1/payments` | `admin`, `federation`, `referee` (own) | List payments (`?format=json\|csv`) | `payments.ts:253-285` |
| `POST` | `/api/v1/payments/generate` | `admin`, `federation` | Generate payment lines for validated fixture -> `201`/`200` | `payments.ts:327-414` |
| `GET/PATCH` | `/api/v1/payments/:id` | `admin`, `federation`, `referee` (`GET` own) | Read payment (+ receipts/corrections/advances) or adjust | `payments.ts:416-570` |
| `POST` | `/api/v1/payments/:id/correction` | `admin`, `federation` | Append-only correction on `paid` line -> `201` | `payments.ts:460-486` |
| `POST` | `/api/v1/payments/:id/receipts` | `admin`, `federation` | Upload payment receipt -> `201` | `payments.ts:490-518` |
| `POST` | `/api/v1/payments/:id/validate` | `admin`, `federation` | Validate (`presence`, `match`, `expenses` required) | `payments.ts:572-592` |
| `POST` | `/api/v1/payments/:id/pay` | `admin`, `federation` | Mark `paid` with `payment_ref` | `payments.ts:596-616` |
| `POST` | `/api/v1/payments/:id/contest` | `admin`, `federation`, `referee` (own) | Contest unpaid line | `payments.ts:621-642` |
| `POST` | `/api/v1/payments/:id/resolve` | `admin`, `federation` | Resolve contested line (`due` or `cancelled`) | `payments.ts:646-658` |
| `POST` | `/api/v1/payments/:id/cancel` | `admin`, `federation` | Cancel unpaid line | `payments.ts:660-674` |
| `GET/POST` | `/api/v1/advances` | `admin`, `federation`, `referee` (own) | List or request advance | `payments.ts:682-745` |
| `POST` | `/api/v1/advances/:id/decide` | `admin`, `federation` | `approved \| paid \| settled \| rejected` | `payments.ts:752-781` |
| `POST` | `/api/v1/advances/:id/settle` | `admin`, `federation` | Deduct paid advance from unpaid payment line | `payments.ts:788-825` |
| `GET/POST` | `/api/v1/incidents` | `admin`, `federation`, `referee` (own absence/late) | List or report incident | `discipline.ts:33-103` |
| `GET/PATCH` | `/api/v1/incidents/:id` | `admin`, `federation`, `referee` (own) | Read or update incident | `discipline.ts:105-163` |
| `GET/POST` | `/api/v1/cases` | `admin`, `federation`, `referee` (`GET` own) | List or open disciplinary case | `discipline.ts:212-262` |
| `GET` | `/api/v1/cases/:id` | `admin`, `federation`, `referee` (own) | Read case + defence | `discipline.ts:202-210` |
| `POST` | `/api/v1/cases/:id/hearing` | `admin`, `federation` | Schedule hearing | `discipline.ts:264-282` |
| `POST` | `/api/v1/cases/:id/decide` | `admin`, `federation` | Issue first-instance or appeal decision | `discipline.ts:306-374` |
| `POST` | `/api/v1/cases/:id/appeal` | `admin`, `federation`, `referee` (own) | Appeal decided case | `discipline.ts:445-470` |
| `POST` | `/api/v1/cases/:id/close` | `admin`, `federation` | Close decided case | `discipline.ts:472-488` |
| `GET/POST` | `/api/v1/cases/:id/defence` | `admin`, `federation`, `referee` (own `POST`) | Read or file written defence | `self-service.ts:411-447` |
| `GET/POST` | `/api/v1/licences` | `admin`, `federation` | List (`?expiringWithin=`) or add licence | `training.ts:28-64` |
| `PATCH/DELETE` | `/api/v1/licences/:id` | `PATCH` staff; `DELETE` `admin` | Update/renew or delete licence | `training.ts:66-105` |
| `PUT` | `/api/v1/fitness/:officialId` | `admin`, `federation` | Record fitness test (appends to history) | `training.ts:157-186` |
| `GET/POST` | `/api/v1/courses` | `GET` all non-tagger; `POST` staff | List or create course/exam/camp | `training.ts:345-435` |
| `GET/PATCH/DELETE` | `/api/v1/courses/:id` | `GET` non-tagger; `PATCH/DELETE` owner | Read, edit, delete or soft-close course | `training.ts:375-497` |
| `POST` | `/api/v1/courses/:id/enrol` | `admin`, `federation` | Enrol officials | `training.ts:535-550` |
| `POST` | `/api/v1/courses/:id/unenrol` | `admin`, `federation` | Unenrol in-progress officials | `training.ts:553-567` |
| `POST` | `/api/v1/courses/:id/complete` | `admin`, `federation` | Mark officials completed | `training.ts:569-586` |
| `PATCH` | `/api/v1/courses/:id/enrolments/:officialId` | `admin`, `federation` | Set enrolment state & `examScore` | `training.ts:593-620` |
| `POST/DELETE` | `/api/v1/courses/:id/enrolment` | `referee` | Self-enrol / self-unenrol | `training.ts:624-659` |
| `GET` | `/api/v1/me` | `referee` (any `officialId`) | Personal dashboard summary | `me.ts:23-49` |
| `GET` | `/api/v1/me/designations` | `referee` | Personal designations (`?from=&to=&state=`) | `me.ts:51-79` |
| `GET` | `/api/v1/me/history` | `referee` | Paged officiated matches (`?limit=&offset=`) | `me.ts:82-102` |
| `GET` | `/api/v1/me/calendar.ics` | `referee` | RFC 5545 iCalendar feed | `self-service.ts:83-136` |
| `GET` | `/api/v1/me/convocations/:fixtureId` | `referee` | Official convocation for published fixture | `self-service.ts:142-187` |
| `GET` | `/api/v1/me/earnings` | `referee` | Earnings grouped by `season` or `year` | `self-service.ts:193-210` |
| `GET` | `/api/v1/me/payments/:id/slip` | `referee` | Payment slip for `paid` line | `self-service.ts:212-251` |
| `DELETE` | `/api/v1/me/advances/:id` | `referee` | Withdraw `requested` advance | `self-service.ts:254-279` |
| `GET` | `/api/v1/notifications` | All signed-in | Cursor-paged inbox (`?unread=&limit=&cursor=`) | `notifications.ts:45-77` |
| `POST` | `/api/v1/notifications/read-all` | All signed-in | Mark all visible read | `notifications.ts:79-88` |
| `POST/DELETE` | `/api/v1/notifications/:id(/read)` | All signed-in | Mark read or dismiss | `notifications.ts:90-119` |
| `GET` | `/api/v1/notifications/outbox` | `admin`, `federation` | View delivery queue (`?status=&limit=&cursor=`) | `outbox.ts:59-86` |
| `POST` | `/api/v1/notifications/outbox/:id/retry` | `admin` | Requeue failed/dead message | `outbox.ts:89-113` |
| `GET` | `/api/v1/reports/{overview,workload,absences,fees,reconciliation}` | `admin`, `federation` | Operational & financial reports (`?format=json\|csv`) | `reports.ts:34-198` |
| `GET` | `/api/v1/snapshot` | `admin`, `federation` | Full staff SPA state (`?from=&to=`) | `snapshot.ts:52-289` |
| `GET` | `/api/v1/audit` | `admin`, `federation` | Cursor-paged append-only audit log | `audit.ts:19-57` |
| `POST` | `/api/v1/admin/run-jobs` | `admin` | Manually trigger `runDaily` + `runFrequent` | `index.ts:104-108` |
