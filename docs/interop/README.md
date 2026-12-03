# ARIS — Neutral Interoperability Boundary (Design Only)

**Status:** Design specification & optional mapping schema (`0021_external_mappings.sql`). **No live external integration is active in this phase.**

## 1. Core Principles

- **Independence:** ARIS operates standalone with its own D1 database, R2 storage, authentication, and `/api/v1/*` endpoints. Zero runtime dependency on NAFCORA or ScoutIQ.
- **Canonical Identifiers:** Internal IDs remain stable UUIDs/slugs. Countries use ISO 3166-1 alpha-3 (`MAR`, `SEN`, `CAF`); ISO2 is maintained alongside for reference conversion.
- **Timestamps & Timezones:** All stored instants are UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SS.sssZ`), paired with the venue's IANA timezone (`countries.timezone`).
- **Money:** Whole currency units with explicit ISO 4217 currency code and explicit `payer_type` / `payer_id` ownership.
- **Fixture vs Match:** `fixtures.id` represents the scheduled/staffed event; `matches.id` represents the played/reviewed match record.

## 2. Optional Mapping Table (`external_mappings`)

`api/migrations/0021_external_mappings.sql` provides an additive mapping table keyed by `(provider, scope_key, entity_type, external_id) -> aris_id`. Never auto-match officials by name.

## 3. Future Activation Prerequisites

Before any live machine-to-machine (M2M) connection is enabled:
1. Explicit legal/institutional agreement on data ownership and payer authority.
2. Scoped M2M service credentials (rotation, revocation, least privilege) separated from browser cookie CSRF (`sameOriginOnly`).
3. Idempotent versioned upserts, cursor pagination, signed webhooks with retry/dead-letter handling, and independent security review.
4. Reconciled OpenAPI inventory: see `docs/audit/ARIS_OPENAPI_SPEC.yaml`.
