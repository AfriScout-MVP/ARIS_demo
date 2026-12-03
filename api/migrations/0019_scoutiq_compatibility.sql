-- ARIS — ScoutIQ schema compatibility for shared domain tables.
--
-- Aligns column names and shared attributes on common entities with ScoutIQ:
--   countries        ≈ supported_countries (is_active)
--   federations      ≈ federations         (agreement_signed_at, created_by, updated_at)
--   competitions     ≈ leagues             (country, federation_id, level, extra_data, created_at, updated_at)
--   stadiums         ≈ federation_stadiums (federation_id, address, updated_at)
--   teams            ≈ teams               (league_id, extra_data, updated_at)
--   officials        ≈ match_officials     (official_type, full_name, licence_number, grade, federation_id, affiliated_team_id, licence_expires_on, suspended_until)
--   users            ≈ users               (full_name, preferred_language, is_active, phone_number, country, timezone, updated_at)
--   fixtures         ≈ federation_fixtures (federation_id, match_id, updated_at)
--   designations     ≈ fixture_assignments (convoked_at, responded_at, decline_reason, override_note)
--   match_decisions  ≈ match_events        (event_type, subevent, created_by_user_id, last_modified_by_user_id, last_modified_at)

-- 1. countries (supported_countries)
ALTER TABLE countries RENAME COLUMN active TO is_active;

-- 2. federations
ALTER TABLE federations ADD COLUMN agreement_signed_at TEXT;
ALTER TABLE federations ADD COLUMN created_by TEXT REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE federations ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
UPDATE federations SET updated_at = created_at;

-- 3. competitions (leagues)
DROP INDEX IF EXISTS idx_competitions_country;
ALTER TABLE competitions RENAME COLUMN country_code TO country;
ALTER TABLE competitions ADD COLUMN federation_id TEXT REFERENCES federations (id) ON DELETE SET NULL;
ALTER TABLE competitions ADD COLUMN level INTEGER NOT NULL DEFAULT 1;
ALTER TABLE competitions ADD COLUMN extra_data TEXT NOT NULL DEFAULT '{}';
ALTER TABLE competitions ADD COLUMN created_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
ALTER TABLE competitions ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
CREATE INDEX idx_competitions_country ON competitions (country);
UPDATE competitions
   SET federation_id = (SELECT f.id FROM federations f WHERE f.country = competitions.country),
       level = CASE WHEN tier = 'd2' THEN 2 ELSE 1 END;

-- 4. stadiums (federation_stadiums)
ALTER TABLE stadiums ADD COLUMN federation_id TEXT REFERENCES federations (id) ON DELETE SET NULL;
ALTER TABLE stadiums ADD COLUMN address TEXT;
ALTER TABLE stadiums ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
UPDATE stadiums
   SET federation_id = (SELECT f.id FROM federations f WHERE f.country = stadiums.country),
       updated_at = created_at;

-- 5. teams
ALTER TABLE teams ADD COLUMN league_id TEXT REFERENCES competitions (id) ON DELETE SET NULL;
ALTER TABLE teams ADD COLUMN extra_data TEXT NOT NULL DEFAULT '{}';
ALTER TABLE teams ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
UPDATE teams SET updated_at = created_at;

-- 6. officials (match_officials)
DROP INDEX IF EXISTS idx_officials_kind_status;
ALTER TABLE officials RENAME COLUMN kind TO official_type;
ALTER TABLE officials RENAME COLUMN name TO full_name;
ALTER TABLE officials RENAME COLUMN licence_no TO licence_number;
ALTER TABLE officials RENAME COLUMN level TO grade;
ALTER TABLE officials ADD COLUMN federation_id TEXT REFERENCES federations (id) ON DELETE SET NULL;
ALTER TABLE officials ADD COLUMN affiliated_team_id TEXT REFERENCES teams (id) ON DELETE SET NULL;
ALTER TABLE officials ADD COLUMN licence_expires_on TEXT;
ALTER TABLE officials ADD COLUMN suspended_until TEXT;
CREATE INDEX idx_officials_kind_status ON officials (official_type, status);
UPDATE officials
   SET federation_id = (SELECT f.id FROM federations f WHERE f.country = officials.country_code);

-- 7. users
ALTER TABLE users RENAME COLUMN name TO full_name;
ALTER TABLE users RENAME COLUMN locale TO preferred_language;
ALTER TABLE users RENAME COLUMN active TO is_active;
ALTER TABLE users ADD COLUMN phone_number TEXT;
ALTER TABLE users ADD COLUMN country TEXT;
ALTER TABLE users ADD COLUMN timezone TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
UPDATE users
   SET country = COALESCE(
         (SELECT f.country FROM federations f WHERE f.id = users.federation_id),
         (SELECT o.country_code FROM officials o WHERE o.id = users.official_id)
       ),
       updated_at = created_at;

-- 8. fixtures (federation_fixtures)
ALTER TABLE fixtures ADD COLUMN federation_id TEXT REFERENCES federations (id) ON DELETE SET NULL;
ALTER TABLE fixtures ADD COLUMN match_id TEXT REFERENCES matches (id) ON DELETE SET NULL;
ALTER TABLE fixtures ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';
UPDATE fixtures
   SET federation_id = (SELECT f.id FROM federations f WHERE f.country = fixtures.country_code),
       match_id = (SELECT m.id FROM matches m WHERE m.fixture_id = fixtures.id),
       updated_at = created_at;

-- 9. designations (fixture_assignments)
ALTER TABLE designations ADD COLUMN convoked_at TEXT;
ALTER TABLE designations ADD COLUMN responded_at TEXT;
ALTER TABLE designations ADD COLUMN decline_reason TEXT;
ALTER TABLE designations ADD COLUMN override_note TEXT;

-- 10. match_decisions (match_events)
ALTER TABLE match_decisions RENAME COLUMN type TO event_type;
ALTER TABLE match_decisions RENAME COLUMN sub_event TO subevent;
ALTER TABLE match_decisions RENAME COLUMN tagged_by TO created_by_user_id;
ALTER TABLE match_decisions ADD COLUMN last_modified_by_user_id TEXT REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE match_decisions ADD COLUMN last_modified_at TEXT;
