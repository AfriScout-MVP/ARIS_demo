import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { assertCapability, assertCountry, countryFilter, isLeague } from "../lib/access";
import { auditStmt } from "../lib/audit";
import { CAPABILITIES, ROLE_TEMPLATES, capabilitiesForTemplate } from "../lib/capabilities";
import { ApiError, notFound, readJson, uuid } from "../lib/http";
import { currentUser, staffOrLeague } from "../middleware/auth";

export const memberships = new Hono<AppEnv>();

const TEMPLATE_KEYS = Object.keys(ROLE_TEMPLATES) as [keyof typeof ROLE_TEMPLATES, ...(keyof typeof ROLE_TEMPLATES)[]];

const createSchema = z.object({
  userId: z.string().min(1),
  orgType: z.enum(["federation", "league"]),
  orgId: z.string().min(1),
  template: z.enum(TEMPLATE_KEYS),
  capabilities: z.array(z.enum(CAPABILITIES)).optional(),
  expiresAt: z.string().optional().nullable(),
});

memberships.get("/", staffOrLeague, async (c) => {
  const user = currentUser(c);
  if (isLeague(user)) {
    assertCapability(user, "memberships.manage");
    const { results } = await c.env.DB.prepare(
      `SELECT m.id, m.user_id AS userId, u.email AS userEmail, u.full_name AS userName,
              m.org_type AS orgType, m.org_id AS orgId, m.country_code AS countryCode,
              m.template, m.capabilities, m.status, m.expires_at AS expiresAt,
              m.created_at AS createdAt, m.revoked_at AS revokedAt
         FROM user_memberships m
         JOIN users u ON u.id = m.user_id
        WHERE m.org_type = 'league' AND m.org_id = ?
        ORDER BY m.created_at DESC`,
    )
      .bind(user.leagueId)
      .all();
    return c.json({
      memberships: results.map((r) => ({ ...r, capabilities: capabilitiesForTemplate(String(r.template), JSON.parse(String(r.capabilities || "[]"))) })),
    });
  }

  const scope = countryFilter(user, "m.country_code");
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.user_id AS userId, u.email AS userEmail, u.full_name AS userName,
            m.org_type AS orgType, m.org_id AS orgId, m.country_code AS countryCode,
            m.template, m.capabilities, m.status, m.expires_at AS expiresAt,
            m.created_at AS createdAt, m.revoked_at AS revokedAt
       FROM user_memberships m
       JOIN users u ON u.id = m.user_id
      WHERE ${scope.sql}
      ORDER BY m.created_at DESC`,
  )
    .bind(...scope.params)
    .all();

  return c.json({
    memberships: results.map((r) => ({ ...r, capabilities: capabilitiesForTemplate(String(r.template), JSON.parse(String(r.capabilities || "[]"))) })),
  });
});

memberships.post("/", staffOrLeague, async (c) => {
  const user = currentUser(c);
  const body = await readJson(c, createSchema);

  if (body.userId === user.id && user.role !== "admin") {
    throw new ApiError(403, "self_grant_forbidden", "Users cannot grant themselves organization memberships");
  }

  let orgCountry: string | null = null;
  if (body.orgType === "league") {
    const league = await c.env.DB.prepare("SELECT id, country_code, status FROM leagues WHERE id = ?")
      .bind(body.orgId)
      .first<{ id: string; country_code: string; status: string }>();
    if (!league) throw notFound("League");
    if (league.status !== "active") throw new ApiError(409, "league_archived", "League is archived");
    orgCountry = league.country_code;
  } else {
    if (isLeague(user)) throw new ApiError(403, "forbidden", "League users cannot grant federation memberships");
    const fed = await c.env.DB.prepare("SELECT id, country, status FROM federations WHERE id = ?")
      .bind(body.orgId)
      .first<{ id: string; country: string; status: string }>();
    if (!fed) throw notFound("Federation");
    orgCountry = fed.country;
  }

  if (isLeague(user)) {
    assertCapability(user, "memberships.manage");
    if (body.orgType !== "league" || body.orgId !== user.leagueId) {
      throw notFound("League");
    }
    if (body.template === "federation_staff") {
      throw new ApiError(403, "escalation_forbidden", "Cannot grant federation_staff template inside a league");
    }
  } else {
    assertCountry(user, orgCountry, "Organization");
  }

  const targetUser = await c.env.DB.prepare("SELECT id, role FROM users WHERE id = ?")
    .bind(body.userId)
    .first<{ id: string; role: string }>();
  if (!targetUser) throw notFound("User");

  const id = uuid();
  const capsJson = JSON.stringify(body.capabilities ?? []);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO user_memberships (id, user_id, org_type, org_id, country_code, template, capabilities, expires_at, granted_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, org_type, org_id) DO UPDATE SET
         template = excluded.template,
         capabilities = excluded.capabilities,
         status = 'active',
         expires_at = excluded.expires_at,
         revoked_at = NULL,
         granted_by = excluded.granted_by`,
    ).bind(id, body.userId, body.orgType, body.orgId, orgCountry, body.template, capsJson, body.expiresAt ?? null, user.id),
    auditStmt(c.env.DB, user, {
      action: "membership.grant",
      entity: "user_membership",
      entityId: id,
      after: { userId: body.userId, orgType: body.orgType, orgId: body.orgId, template: body.template },
      countryCode: orgCountry,
      ip: c.get("ip"),
    }),
  ]);

  return c.json({ ok: true }, 201);
});

memberships.post("/:id/revoke", staffOrLeague, async (c) => {
  const user = currentUser(c);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT id, org_type, org_id, country_code, status FROM user_memberships WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; org_type: string; org_id: string; country_code: string; status: string }>();
  if (!existing) throw notFound("Membership");

  if (isLeague(user)) {
    assertCapability(user, "memberships.manage");
    if (existing.org_type !== "league" || existing.org_id !== user.leagueId) throw notFound("Membership");
  } else {
    assertCountry(user, existing.country_code, "Membership");
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE user_memberships SET status = 'revoked', revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
    ).bind(id),
    auditStmt(c.env.DB, user, {
      action: "membership.revoke",
      entity: "user_membership",
      entityId: id,
      before: { status: existing.status },
      after: { status: "revoked" },
      countryCode: existing.country_code,
      ip: c.get("ip"),
    }),
  ]);

  return c.json({ ok: true });
});
