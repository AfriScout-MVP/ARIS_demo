# ARIS — Security & Data Protection Audit

> **Scope:** Security posture of `api/src/` and `site/src/` (authentication, authorization, tenant isolation, media handling, input validation, secrets, auditability, and data protection).

---

## 1. Security Controls Already Implemented

1. **Password Security (`api/src/lib/crypto.ts:3-46`):**
   - PBKDF2-SHA256 with `100,000` iterations and 16-byte random per-user salt.
   - Constant-time byte comparison (`timingSafeEqual`).
   - `burnVerify()` executes full PBKDF2 work when an email does not exist, mitigating timing-based account enumeration.
   - Minimum password length `12` (`MIN_PASSWORD = 12`), max `200`.
   - `must_change_password` flag blocks all non-`/auth/*` routes (`403 password_change_required`) until staff-provisioned/reset passwords are changed.
2. **JWT & Session Revocation (`api/src/lib/crypto.ts:50-92`, `api/src/middleware/auth.ts:70-92`):**
   - Algorithm pinned to `HS256` (`if (header.alg !== "HS256") return null`).
   - 12-hour TTL (`SESSION_SECONDS = 43200`).
   - `jti` checked against `revoked_tokens` on every request; `token_version` checked against `users.token_version`; `isUsable()` checks `user.active`, `federations.status`, and `countries.is_active` on **every** request.
   - `HttpOnly; SameSite=Lax; Path=/` cookie (`Secure` when HTTPS).
3. **CSRF & Security Headers (`api/src/middleware/security.ts:6-41`):**
   - `sameOriginOnly` enforces `Origin` / `Sec-Fetch-Site` on all unsafe HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`).
   - Every API response sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, and `Cache-Control: no-store` (unless overridden by public cacheable routes).
4. **Brute-Force & Abuse Throttling:**
   - Login & Change-Password: `5` failures/email or `30`/IP per 15 min (`login_attempts`).
   - Password Reset (`forgot` / `reset`): `3`/email & `20`/IP per 15 min (`auth_throttle`); reset tokens stored as SHA-256 hex (`password_resets`), single-use, 60-min TTL.
   - Public Contact Form: `5`/IP/hour & `300`/day (`contact_throttle`), IP stored as salted SHA-256, honeypot `website` field, HTML stripped via `plainText()`.
5. **Cross-Tenant Isolation (`api/src/lib/access.ts`):**
   - Federation seats and taggers are confined to their own country in SQL (`countryFilter`, `taggingCountryFilter`) and receive **`404 Not Found`** (not `403`) on foreign-country IDs to prevent resource existence leakage.
   - Continental (`CAF`) records are restricted to `admin`.
6. **File Upload & Media Serving (`api/src/lib/media.ts`):**
   - Magic-byte sniffing (`sniff()`) restricts uploads to PDF, PNG, JPEG, WebP (`<= 8 MB`).
   - User-uploaded SVGs are forbidden at both application and DB levels (`CHECK (content_type <> 'image/svg+xml' OR uploaded_by IS NULL)`).
   - Served with `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`, and owner-based access control (`canReadAsset()`) for `private` assets (referee photos, documents, receipts).
7. **CSV Formula Injection Protection (`api/src/lib/csv.ts:7-16`):**
   - Non-numeric cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'`.
8. **Append-Only Audit Trail (`api/migrations/0010`, `0005`, `0015`, `api/src/lib/audit.ts`):**
   - `audit_log`, `designation_history`, and `payment_corrections` are protected by SQLite `BEFORE UPDATE` / `BEFORE DELETE` `RAISE(ABORT)` triggers.
   - Federation seats see only their own country's audit log with `ip: null` (`audit.ts:54`).

---

## 2. Identified Security Risks & Gaps (By Severity)

| Severity | Finding | Details & Evidence | Recommendation |
| :--- | :--- | :--- | :--- |
| **Medium** | **No IP-based / global rate limiting on authenticated write endpoints** | Only `/auth/login`, `/auth/change-password`, `/auth/forgot`, `/auth/reset`, and `/public/contact` have DB-backed rate limits. Authenticated endpoints (e.g., `/autofill`, `/snapshot`, file uploads) rely on Cloudflare platform limits. | Add Cloudflare WAF / Rate Limiting rules on `/api/v1/*` in production. |
| **Medium** | **No automated malware/virus scanning on uploaded PDFs/images** | `media.ts:26-33` validates magic bytes and size (`8 MB`) and serves with sandbox CSP, which mitigates XSS, but does not scan PDFs for malicious payloads before download by federation staff. | Consider async R2 object scanning or Content-Disposition `attachment` (already set for PDFs) + staff guidance. |
| **Medium** | **No API key / OAuth2 / mTLS mechanism for external service-to-service consumers** | Currently, external callers would have to use `POST /auth/login` with a user account + `Bearer` JWT (12h TTL) and same-origin `Origin` header for unsafe methods (`sameOriginOnly` rejects cross-origin `POST/PUT/PATCH/DELETE` even when using `Authorization: Bearer`!). | For future NAFCORA/external integrations, introduce dedicated service-to-service auth (e.g., scoped API tokens / mTLS / HMAC) and exempt non-cookie Bearer requests from `sameOriginOnly` CSRF checks. |
| **Low** | **CSRF middleware runs on Bearer-authenticated unsafe requests** | `sameOriginOnly` (`security.ts:22-41`) checks `Origin` / `Sec-Fetch-Site` on *all* unsafe requests regardless of `c.get("viaCookie")`. While safe for browser SPA, this blocks legitimate non-browser cross-origin API clients using `Bearer` tokens if they send an `Origin` header. | Gate `sameOriginOnly` on `c.get("viaCookie")` or absence of `Authorization: Bearer`. |
| **Low** | **Local `.env` / `.dev.vars` files present in workspace** | `api/.env` and `api/.dev.vars` exist locally (gitignored via `api/.gitignore`). Ensure CI/production secrets remain exclusively in GitHub/Cloudflare Secrets. | Verify `.gitignore` coverage before any release (already ignored). |
| **Low** | **Static `public` media IDs are predictable if enumerated, though only used for flags/crests/logos** | `GET /api/v1/media/:id` serves `visibility = 'public'` without auth; private assets require session + `canReadAsset()`. | Acceptable; keep all PII/documents `visibility = 'private'`. |
| **Info** | **No dedicated `medical` data table** | Medical information is limited to uploaded `documents` with `kind = 'medical'` (`0004_officials.sql:50`), stored privately in R2. No structured medical diagnosis fields exist. | Maintain `private` visibility and consider retention/purging policies for expired medical certs. |
