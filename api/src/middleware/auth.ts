import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import type { AppEnv, AuthUser, Locale, Role, WorkspaceGrant } from "../env";
import { ApiError, forbidden } from "../lib/http";
import { verifyToken } from "../lib/crypto";
import { capabilitiesForTemplate } from "../lib/capabilities";

export const SESSION_COOKIE = "aris_session";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  official_id: string | null;
  federation_id: string | null;
  locale: Locale;
  active: number;
  token_version: number;
  must_change_password: number;
  fed_code: string | null;
  fed_country: string | null;
  fed_status: string | null;
  country_active: number | null;
}

/** The one query that turns a user id into a caller — also used by sign-in so both agree. */
const USER_COLUMNS = `u.id, u.email, u.full_name AS name, u.role, u.official_id, u.federation_id, u.preferred_language AS locale, u.is_active AS active, u.token_version, u.must_change_password,
         f.code AS fed_code, f.country AS fed_country, f.status AS fed_status, c.is_active AS country_active`;
const USER_FROM = `FROM users u
    LEFT JOIN federations f ON f.id = u.federation_id
    LEFT JOIN countries c ON c.code = f.country`;
export const USER_SQL = `SELECT ${USER_COLUMNS} ${USER_FROM}`;
/** Every request: the caller, plus whether this very token was signed out (one round trip). */
const SESSION_SQL = `SELECT ${USER_COLUMNS}, EXISTS (SELECT 1 FROM revoked_tokens WHERE jti = ?1) AS revoked ${USER_FROM} WHERE u.id = ?2`;
/** Sign-in additionally needs the password hash, which no other request should load. */
export const LOGIN_SQL = `SELECT ${USER_COLUMNS}, u.password_hash ${USER_FROM}`;

/**
 * Whether the account may be used right now. A federation seat dies with its federation:
 * suspending the federation or withdrawing the country from the supported list closes every seat at once.
 */
export function isUsable(row: Pick<UserRow, "role" | "active" | "fed_status" | "country_active">) {
  if (row.active !== 1) return false;
  // a tagger is attached to a federation exactly like a federation seat, and dies with it the same way
  if (row.role === "federation" || row.role === "tagger") return row.fed_status === "active" && row.country_active === 1;
  return true;
}

export function toAuthUser(row: UserRow, workspaces: WorkspaceGrant[] = [], requestedWorkspace?: string | null): AuthUser {
  const hasFederation = row.role === "federation" || row.role === "tagger";
  let activeWorkspace: WorkspaceGrant | null = null;
  if (requestedWorkspace) {
    const [orgType, orgId] = requestedWorkspace.split(":");
    activeWorkspace = workspaces.find((w) => w.orgType === orgType && w.orgId === orgId) ?? null;
  } else if (row.role === "league" && workspaces.length > 0) {
    activeWorkspace = workspaces.find((w) => w.orgType === "league") ?? workspaces[0];
  }
  const leagueId = activeWorkspace?.orgType === "league" ? activeWorkspace.orgId : null;
  const country = activeWorkspace
    ? activeWorkspace.countryCode
    : hasFederation
      ? row.fed_country
      : null;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    officialId: row.official_id,
    federationId: row.federation_id,
    leagueId,
    country,
    federationCode: hasFederation ? row.fed_code : null,
    locale: row.locale,
    mustChangePassword: row.must_change_password === 1,
    workspaces,
    activeWorkspace,
  };
}

interface MembershipRow {
  id: string;
  org_type: "federation" | "league";
  org_id: string;
  country_code: string;
  template: string;
  capabilities: string;
  org_code: string;
  org_name: string;
}

export async function loadUserWorkspaces(db: D1Database, userId: string): Promise<WorkspaceGrant[]> {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.org_type, m.org_id, m.country_code, m.template, m.capabilities,
              COALESCE(l.code, f.code) AS org_code,
              COALESCE(l.name, f.name) AS org_name
         FROM user_memberships m
         JOIN countries c ON c.code = m.country_code AND c.is_active = 1
         LEFT JOIN leagues l ON m.org_type = 'league' AND l.id = m.org_id AND l.status = 'active'
         LEFT JOIN federations f ON m.org_type = 'federation' AND f.id = m.org_id AND f.status = 'active'
        WHERE m.user_id = ?
          AND m.status = 'active'
          AND (m.expires_at IS NULL OR m.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
          AND (l.id IS NOT NULL OR f.id IS NOT NULL)
        ORDER BY m.created_at ASC`,
    )
    .bind(userId)
    .all<MembershipRow>();

  return results.map((r) => {
    let custom: string[] = [];
    try {
      const parsed = JSON.parse(r.capabilities);
      if (Array.isArray(parsed)) custom = parsed.filter((x): x is string => typeof x === "string");
    } catch {
      custom = [];
    }
    return {
      id: r.id,
      orgType: r.org_type,
      orgId: r.org_id,
      orgCode: r.org_code,
      orgName: r.org_name,
      countryCode: r.country_code,
      template: r.template,
      capabilities: capabilitiesForTemplate(r.template, custom),
    };
  });
}

/**
 * Resolves the caller from a session cookie or a Bearer token and loads the
 * account from the database on every request — so deactivating a user,
 * changing their password or signing out takes effect immediately, not when the token expires.
 */
export const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("user", null);
  c.set("viaCookie", false);
  c.set("token", null);
  c.set("ip", c.req.header("cf-connecting-ip") ?? "unknown");

  const bearer = c.req.header("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const cookie = getCookie(c, SESSION_COOKIE);
  const token = bearer ?? cookie;

  if (token) {
    const payload = await verifyToken(token, c.env.JWT_SECRET);
    if (payload) {
      const row = await c.env.DB.prepare(SESSION_SQL).bind(payload.jti, payload.sub).first<UserRow & { revoked: number }>();
      if (row && !row.revoked && isUsable(row) && row.token_version === payload.tv) {
        const workspaces = await loadUserWorkspaces(c.env.DB, row.id);
        const requested = c.req.header("x-workspace-org") ?? null;
        const authUser = toAuthUser(row, workspaces, requested);
        // A pure league account with no active league membership (e.g. revoked or archived league) cannot act.
        if (row.role !== "league" || authUser.activeWorkspace !== null) {
          c.set("token", payload);
          c.set("user", authUser);
          c.set("viaCookie", !bearer && !!cookie);
        }
      }
    }
  }
  await next();
};

export function currentUser(c: { get: (k: "user") => AuthUser | null }): AuthUser {
  const user = c.get("user");
  if (!user) throw new ApiError(401, "unauthenticated", "Sign in to continue");
  return user;
}

/** Route guard: the caller must be signed in and hold one of `roles`. */
export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = currentUser(c);
    if (!roles.includes(user.role)) throw forbidden();
    await next();
  };
}

/** Admin and federation seats — everyone who runs national/continental federation operations. */
export const staff = requireRole("admin", "federation");

/** Admin, federation, and league seats — routes with explicit league/delegation scoping. */
export const staffOrLeague = requireRole("admin", "federation", "league");
