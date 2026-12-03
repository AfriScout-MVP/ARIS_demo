-- ARIS — Optional additive external ID mapping table for future interoperability.
-- Internal ARIS flows never require external IDs or external network access.

CREATE TABLE external_mappings (
  id           TEXT PRIMARY KEY,
  provider     TEXT NOT NULL,
  scope_key    TEXT NOT NULL,
  entity_type  TEXT NOT NULL CHECK (entity_type IN (
                 'country', 'federation', 'league', 'competition',
                 'team', 'stadium', 'official', 'fixture', 'match', 'payment'
               )),
  external_id  TEXT NOT NULL,
  aris_id      TEXT NOT NULL,
  source       TEXT NOT NULL DEFAULT 'manual',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (provider, scope_key, entity_type, external_id)
);
CREATE INDEX idx_external_mappings_aris ON external_mappings (entity_type, aris_id);
