import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { assertCountry, countryFilter, isLeague, scopeCountry } from "../lib/access";
import { auditStmt } from "../lib/audit";
import { ApiError, notFound, readJson, uuid } from "../lib/http";
import { currentUser, staff, staffOrLeague } from "../middleware/auth";

export const leagues = new Hono<AppEnv>();

const createSchema = z.object({
  countryCode: z.string().trim().length(3).transform((s) => s.toUpperCase()).optional(),
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().max(180).optional(),
});

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.string().trim().max(180).nullable().optional(),
  status: z.enum(["active", "archived"]).optional(),
});

leagues.get("/", staffOrLeague, async (c) => {
  const user = currentUser(c);
  if (isLeague(user)) {
    const { results } = await c.env.DB.prepare(
      `SELECT l.id, l.federation_id AS federationId, l.country_code AS countryCode, l.code, l.name,
              l.legal_name AS legalName, l.status, l.created_at AS createdAt, l.updated_at AS updatedAt
         FROM leagues l
        WHERE l.id = ?`,
    )
      .bind(user.leagueId)
      .all();
    return c.json({ leagues: results });
  }
  const scope = countryFilter(user, "l.country_code");
  const { results } = await c.env.DB.prepare(
    `SELECT l.id, l.federation_id AS federationId, l.country_code AS countryCode, l.code, l.name,
            l.legal_name AS legalName, l.status, l.created_at AS createdAt, l.updated_at AS updatedAt
       FROM leagues l
      WHERE ${scope.sql}
      ORDER BY l.country_code ASC, l.name ASC`,
  )
    .bind(...scope.params)
    .all();
  return c.json({ leagues: results });
});

leagues.post("/", staff, async (c) => {
  const user = currentUser(c);
  const body = await readJson(c, createSchema);
  const countryCode = scopeCountry(user, body.countryCode);
  if (!countryCode || countryCode === "CAF") {
    throw new ApiError(400, "invalid_country", "A league must belong to a supported national federation");
  }
  assertCountry(user, countryCode, "Country");

  const fed = await c.env.DB.prepare(
    `SELECT f.id, c.is_active AS countryActive
       FROM federations f
       JOIN countries c ON c.code = f.country
      WHERE f.country = ? AND f.status = 'active'`,
  )
    .bind(countryCode)
    .first<{ id: string; countryActive: number }>();

  if (!fed || fed.countryActive !== 1) {
    throw new ApiError(400, "federation_required", "An active national federation is required before creating a league");
  }

  const dup = await c.env.DB.prepare("SELECT id FROM leagues WHERE country_code = ? AND lower(code) = lower(?)")
    .bind(countryCode, body.code)
    .first();
  if (dup) throw new ApiError(409, "duplicate_league", "A league with this code already exists in this country");

  const id = uuid();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO leagues (id, federation_id, country_code, code, name, legal_name)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(id, fed.id, countryCode, body.code, body.name, body.legalName ?? null),
    auditStmt(c.env.DB, user, {
      action: "league.create",
      entity: "league",
      entityId: id,
      after: { countryCode, code: body.code, name: body.name },
      countryCode,
      ip: c.get("ip"),
    }),
  ]);

  const league = await c.env.DB.prepare(
    `SELECT id, federation_id AS federationId, country_code AS countryCode, code, name,
            legal_name AS legalName, status, created_at AS createdAt, updated_at AS updatedAt
       FROM leagues WHERE id = ?`,
  )
    .bind(id)
    .first();

  return c.json({ league }, 201);
});

leagues.patch("/:id", staff, async (c) => {
  const user = currentUser(c);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT id, country_code, name, legal_name, status FROM leagues WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; country_code: string; name: string; legal_name: string | null; status: string }>();
  if (!existing) throw notFound("League");
  assertCountry(user, existing.country_code, "League");

  const body = await readJson(c, patchSchema);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE leagues
          SET name = COALESCE(?, name),
              legal_name = CASE WHEN ?1 IS NOT NULL THEN ?2 ELSE legal_name END,
              status = COALESCE(?3, status),
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?4`,
    ).bind(
      body.name ?? null,
      body.legalName !== undefined ? (body.legalName ?? null) : existing.legal_name,
      body.status ?? null,
      id,
    ),
    auditStmt(c.env.DB, user, {
      action: "league.update",
      entity: "league",
      entityId: id,
      before: { name: existing.name, status: existing.status },
      after: body,
      countryCode: existing.country_code,
      ip: c.get("ip"),
    }),
  ]);

  const league = await c.env.DB.prepare(
    `SELECT id, federation_id AS federationId, country_code AS countryCode, code, name,
            legal_name AS legalName, status, created_at AS createdAt, updated_at AS updatedAt
       FROM leagues WHERE id = ?`,
  )
    .bind(id)
    .first();

  return c.json({ league });
});
