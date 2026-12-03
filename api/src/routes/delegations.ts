import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { assertCountry, countryFilter, isLeague } from "../lib/access";
import { auditStmt } from "../lib/audit";
import { CAPABILITIES } from "../lib/capabilities";
import { ApiError, notFound, readJson, uuid } from "../lib/http";
import { currentUser, staff, staffOrLeague } from "../middleware/auth";

export const delegations = new Hono<AppEnv>();

const DELEGATABLE_ACTIONS = [
  "fixtures.manage",
  "appointments.propose",
  "appointments.validate",
  "appointments.publish",
  "assessments.view",
  "assessments.publish",
  "payments.prepare",
  "payments.approve",
  "discipline.intake",
  "discipline.decide",
] as const;

const createSchema = z.object({
  leagueId: z.string().min(1),
  competitionId: z.string().min(1),
  actions: z.array(z.enum(DELEGATABLE_ACTIONS)).min(1),
  payerType: z.enum(["federation", "league"]).default("league"),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

delegations.get("/", staffOrLeague, async (c) => {
  const user = currentUser(c);
  if (isLeague(user)) {
    const { results } = await c.env.DB.prepare(
      `SELECT d.id, d.federation_id AS federationId, d.league_id AS leagueId, l.name AS leagueName,
              d.competition_id AS competitionId, comp.name AS competitionName, comp.season,
              d.country_code AS countryCode, d.actions, d.payer_type AS payerType, d.payer_id AS payerId,
              d.effective_from AS effectiveFrom, d.effective_to AS effectiveTo, d.status,
              d.created_at AS createdAt, d.revoked_at AS revokedAt
         FROM competition_delegations d
         JOIN leagues l ON l.id = d.league_id
         JOIN competitions comp ON comp.id = d.competition_id
        WHERE d.league_id = ?
        ORDER BY d.created_at DESC`,
    )
      .bind(user.leagueId)
      .all();
    return c.json({
      delegations: results.map((r) => ({ ...r, actions: JSON.parse(String(r.actions || "[]")) })),
    });
  }

  const scope = countryFilter(user, "d.country_code");
  const { results } = await c.env.DB.prepare(
    `SELECT d.id, d.federation_id AS federationId, d.league_id AS leagueId, l.name AS leagueName,
            d.competition_id AS competitionId, comp.name AS competitionName, comp.season,
            d.country_code AS countryCode, d.actions, d.payer_type AS payerType, d.payer_id AS payerId,
            d.effective_from AS effectiveFrom, d.effective_to AS effectiveTo, d.status,
            d.created_at AS createdAt, d.revoked_at AS revokedAt
       FROM competition_delegations d
       JOIN leagues l ON l.id = d.league_id
       JOIN competitions comp ON comp.id = d.competition_id
      WHERE ${scope.sql}
      ORDER BY d.created_at DESC`,
  )
    .bind(...scope.params)
    .all();

  return c.json({
    delegations: results.map((r) => ({ ...r, actions: JSON.parse(String(r.actions || "[]")) })),
  });
});

delegations.post("/", staff, async (c) => {
  const user = currentUser(c);
  const body = await readJson(c, createSchema);

  const league = await c.env.DB.prepare(
    "SELECT id, federation_id, country_code, status FROM leagues WHERE id = ?",
  )
    .bind(body.leagueId)
    .first<{ id: string; federation_id: string; country_code: string; status: string }>();
  if (!league) throw notFound("League");
  assertCountry(user, league.country_code, "League");
  if (league.status !== "active") throw new ApiError(409, "league_archived", "Cannot delegate to an archived league");

  const comp = await c.env.DB.prepare(
    "SELECT id, country FROM competitions WHERE id = ?",
  )
    .bind(body.competitionId)
    .first<{ id: string; country: string }>();
  if (!comp) throw notFound("Competition");
  assertCountry(user, comp.country, "Competition");

  if (comp.country !== league.country_code) {
    throw new ApiError(400, "country_mismatch", "Competition and league must belong to the same country");
  }
  if (body.effectiveTo && body.effectiveTo < body.effectiveFrom) {
    throw new ApiError(400, "invalid_dates", "effectiveTo cannot precede effectiveFrom");
  }

  const payerId = body.payerType === "league" ? league.id : league.federation_id;
  const id = uuid();
  const actionsJson = JSON.stringify(Array.from(new Set(body.actions)));

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO competition_delegations
         (id, federation_id, league_id, competition_id, country_code, actions, payer_type, payer_id, effective_from, effective_to, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      league.federation_id,
      league.id,
      comp.id,
      league.country_code,
      actionsJson,
      body.payerType,
      payerId,
      body.effectiveFrom,
      body.effectiveTo ?? null,
      user.id,
    ),
    c.env.DB.prepare(
      `UPDATE competitions
          SET organizer_type = 'league', organizer_id = ?, payer_type = ?, payer_id = ?,
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?`,
    ).bind(league.id, body.payerType, payerId, comp.id),
    auditStmt(c.env.DB, user, {
      action: "delegation.grant",
      entity: "competition_delegation",
      entityId: id,
      after: { leagueId: league.id, competitionId: comp.id, actions: body.actions, payerType: body.payerType },
      countryCode: league.country_code,
      ip: c.get("ip"),
    }),
  ]);

  const row = await c.env.DB.prepare(
    `SELECT d.id, d.federation_id AS federationId, d.league_id AS leagueId, l.name AS leagueName,
            d.competition_id AS competitionId, comp.name AS competitionName, comp.season,
            d.country_code AS countryCode, d.actions, d.payer_type AS payerType, d.payer_id AS payerId,
            d.effective_from AS effectiveFrom, d.effective_to AS effectiveTo, d.status,
            d.created_at AS createdAt, d.revoked_at AS revokedAt
       FROM competition_delegations d
       JOIN leagues l ON l.id = d.league_id
       JOIN competitions comp ON comp.id = d.competition_id
      WHERE d.id = ?`,
  )
    .bind(id)
    .first();

  return c.json({ delegation: row ? { ...row, actions: JSON.parse(String(row.actions || "[]")) } : null }, 201);
});

delegations.post("/:id/revoke", staff, async (c) => {
  const user = currentUser(c);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT id, country_code, competition_id, status FROM competition_delegations WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; country_code: string; competition_id: string; status: string }>();
  if (!existing) throw notFound("Delegation");
  assertCountry(user, existing.country_code, "Delegation");
  if (existing.status === "revoked") return c.json({ ok: true });

  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE competition_delegations SET status = 'revoked', revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
    ).bind(id),
    auditStmt(c.env.DB, user, {
      action: "delegation.revoke",
      entity: "competition_delegation",
      entityId: id,
      before: { status: existing.status },
      after: { status: "revoked" },
      countryCode: existing.country_code,
      ip: c.get("ip"),
    }),
  ]);

  return c.json({ ok: true });
});

// Keep CAPABILITIES import referenced cleanly for future validation extensions
void CAPABILITIES;
