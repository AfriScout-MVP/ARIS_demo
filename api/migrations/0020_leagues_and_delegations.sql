-- ARIS — leagues, organization-scoped memberships, competition delegations, payer ownership,
-- optional coordinates for ARAE travel estimates, and positioning provenance.
-- Additive migration preserving all existing admin/federation/referee/tagger workflows.

-- 1. Leagues (one country has one federation and zero or more league organizations)
CREATE TABLE leagues (
  id             TEXT PRIMARY KEY,
  federation_id  TEXT NOT NULL REFERENCES federations (id) ON DELETE RESTRICT,
  country_code   TEXT NOT NULL REFERENCES countries (code) ON DELETE RESTRICT,
  code           TEXT NOT NULL COLLATE NOCASE,
  name           TEXT NOT NULL,
  legal_name     TEXT,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (country_code, code)
);
CREATE INDEX idx_leagues_country ON leagues (country_code, status);
CREATE INDEX idx_leagues_federation ON leagues (federation_id);

-- 2. Widen users.role to allow 'league' alongside 'admin', 'federation', 'referee', 'tagger'
CREATE TABLE users_v3 (
  id                   TEXT PRIMARY KEY,
  email                TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name            TEXT NOT NULL,
  role                 TEXT NOT NULL CHECK (role IN ('admin', 'federation', 'referee', 'tagger', 'league')),
  official_id          TEXT REFERENCES officials (id) ON DELETE RESTRICT,
  federation_id        TEXT REFERENCES federations (id) ON DELETE RESTRICT,
  password_hash        TEXT NOT NULL,
  preferred_language   TEXT NOT NULL DEFAULT 'fr' CHECK (preferred_language IN ('fr', 'en', 'es', 'de')),
  is_active            INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  token_version        INTEGER NOT NULL DEFAULT 0,
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
  last_login_at        TEXT,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  phone_number         TEXT,
  country              TEXT,
  timezone             TEXT NOT NULL DEFAULT 'UTC',
  updated_at           TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z',
  CHECK ((role = 'referee') = (official_id IS NOT NULL)),
  CHECK ((role IN ('federation', 'tagger')) = (federation_id IS NOT NULL))
);
INSERT INTO users_v3 (
  id, email, full_name, role, official_id, federation_id, password_hash, preferred_language,
  is_active, token_version, must_change_password, last_login_at, created_at,
  phone_number, country, timezone, updated_at
)
SELECT
  id, email, full_name, role, official_id, federation_id, password_hash, preferred_language,
  is_active, token_version, must_change_password, last_login_at, created_at,
  phone_number, country, timezone, updated_at
FROM users;
DROP TABLE users;
ALTER TABLE users_v3 RENAME TO users;
CREATE INDEX idx_users_federation ON users (federation_id) WHERE federation_id IS NOT NULL;
CREATE UNIQUE INDEX uq_users_official ON users (official_id) WHERE official_id IS NOT NULL;

-- 3. Organization-scoped memberships & capability templates (supports single-org and dual-membership users)
CREATE TABLE user_memberships (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  org_type      TEXT NOT NULL CHECK (org_type IN ('federation', 'league')),
  org_id        TEXT NOT NULL,
  country_code  TEXT NOT NULL REFERENCES countries (code),
  template      TEXT NOT NULL,
  capabilities  TEXT NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  expires_at    TEXT,
  granted_by    TEXT REFERENCES users (id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at    TEXT,
  UNIQUE (user_id, org_type, org_id)
);
CREATE INDEX idx_user_memberships_user ON user_memberships (user_id, status);
CREATE INDEX idx_user_memberships_org ON user_memberships (org_type, org_id, status);

-- 4. Competition delegations from a federation to a league
CREATE TABLE competition_delegations (
  id              TEXT PRIMARY KEY,
  federation_id   TEXT NOT NULL REFERENCES federations (id) ON DELETE RESTRICT,
  league_id       TEXT NOT NULL REFERENCES leagues (id) ON DELETE RESTRICT,
  competition_id  TEXT NOT NULL REFERENCES competitions (id) ON DELETE CASCADE,
  country_code    TEXT NOT NULL REFERENCES countries (code),
  actions         TEXT NOT NULL DEFAULT '[]',
  payer_type      TEXT NOT NULL DEFAULT 'league' CHECK (payer_type IN ('federation', 'league')),
  payer_id        TEXT NOT NULL,
  effective_from  TEXT NOT NULL,
  effective_to    TEXT,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  approved_by     TEXT REFERENCES users (id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at      TEXT
);
CREATE INDEX idx_delegations_comp ON competition_delegations (competition_id, status);
CREATE INDEX idx_delegations_league ON competition_delegations (league_id, status);

-- 5. Additive organizer & payer ownership columns on competitions, fixtures, fee_scales, payments, advances
ALTER TABLE competitions ADD COLUMN organizer_type TEXT CHECK (organizer_type IN ('federation', 'league'));
ALTER TABLE competitions ADD COLUMN organizer_id TEXT;
ALTER TABLE competitions ADD COLUMN payer_type TEXT CHECK (payer_type IN ('federation', 'league'));
ALTER TABLE competitions ADD COLUMN payer_id TEXT;

ALTER TABLE fixtures ADD COLUMN organizer_type TEXT CHECK (organizer_type IN ('federation', 'league'));
ALTER TABLE fixtures ADD COLUMN organizer_id TEXT;
ALTER TABLE fixtures ADD COLUMN payer_type TEXT CHECK (payer_type IN ('federation', 'league'));
ALTER TABLE fixtures ADD COLUMN payer_id TEXT;
ALTER TABLE fixtures ADD COLUMN delegation_id TEXT REFERENCES competition_delegations (id) ON DELETE SET NULL;
ALTER TABLE fixtures ADD COLUMN submitted_by TEXT REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE fixtures ADD COLUMN submitted_at TEXT;
CREATE INDEX idx_fixtures_org ON fixtures (organizer_type, organizer_id);

ALTER TABLE fee_scales ADD COLUMN payer_type TEXT CHECK (payer_type IN ('federation', 'league'));
ALTER TABLE fee_scales ADD COLUMN payer_id TEXT;

ALTER TABLE payments ADD COLUMN payer_type TEXT CHECK (payer_type IN ('federation', 'league'));
ALTER TABLE payments ADD COLUMN payer_id TEXT;
ALTER TABLE payments ADD COLUMN prepared_by TEXT REFERENCES users (id) ON DELETE SET NULL;
CREATE INDEX idx_payments_payer ON payments (payer_type, payer_id);

ALTER TABLE advances ADD COLUMN payer_type TEXT CHECK (payer_type IN ('federation', 'league'));
ALTER TABLE advances ADD COLUMN payer_id TEXT;

-- 6. Optional coordinates for real straight-line travel estimates (P2) & positioning provenance
ALTER TABLE stadiums ADD COLUMN lat REAL;
ALTER TABLE stadiums ADD COLUMN lon REAL;
ALTER TABLE officials ADD COLUMN lat REAL;
ALTER TABLE officials ADD COLUMN lon REAL;

ALTER TABLE match_officiating ADD COLUMN provenance TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE match_officiating ADD COLUMN recorded_by TEXT REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE match_officiating ADD COLUMN recorded_at TEXT;
