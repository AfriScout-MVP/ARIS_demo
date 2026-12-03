# ADR-001: Federation & League Institutional Model

**Status:** Accepted (2026-12-02)  
**Context:** ARIS supports national federations (`country_code`), continental ties (`CAF`), referees, and taggers. Professional leagues in the same country need isolated workspaces for delegated competitions without duplicating the national referee registry or bypassing federation licensing/disciplinary authority.

## Decision

1. **Single Identity & Registry:** Keep one `officials` table and `users` identity. Never duplicate official rows per league.
2. **Organizations & Memberships:** Add `leagues` (scoped to `federation_id` + `country_code`) and `user_memberships` (`org_type` = `'federation' | 'league'`, `org_id`, `template`, `capabilities`, `status`, `expires_at`).
3. **Explicit Delegations:** Add `competition_delegations` linking `(federation_id, league_id, competition_id)` with explicit `actions` (JSON), `effective_from`/`effective_to`, `status`, and `payer_type`/`payer_id`.
4. **Explicit Organizer & Payer:** Add nullable `organizer_type`/`organizer_id` and `payer_type`/`payer_id` to `competitions`, `fixtures`, `payments`, `fee_scales`, and `advances`. Legacy records without explicit payer fall back to the host federation.
5. **Backward Compatibility:** Existing `admin`, `federation`, `referee`, and `tagger` roles continue to work identically when no leagues or delegations are configured.
6. **Workspace Context:** Multi-membership users select an active workspace (`X-Workspace-Org` header or default membership); server re-verifies active/non-expired membership on every request and returns 404 for foreign/unauthorized resources.
