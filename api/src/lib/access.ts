// Who may touch what. Every route goes through these helpers, so the three roles mean the same thing everywhere.
//
//   admin       everything, in every country (and the continental CAF competitions)
//   federation  everything that belongs to ONE country — its officials, fixtures, matches, payments, cases …
//   referee     only their own file and what concerns them

import type { AuthUser } from "../env";
import { forbidden, notFound } from "./http";
import { hasCapability, type Capability } from "./capabilities";

export const isAdmin = (u: AuthUser) => u.role === "admin";
export const isFederation = (u: AuthUser) => u.role === "federation" && u.activeWorkspace?.orgType !== "league";
/** Admin and federation seats — those who run national/continental federation operations. */
export const isStaff = (u: AuthUser) => u.role === "admin" || (u.role === "federation" && u.activeWorkspace?.orgType !== "league");
/** True when the caller is operating in an active league workspace (either a league account or a dual-membership user switched to a league). */
export const isLeague = (u: AuthUser) => u.role === "league" || u.activeWorkspace?.orgType === "league";
/** Admin, federation, or league workspace staff. */
export const isStaffOrLeague = (u: AuthUser) => u.role === "admin" || u.role === "federation" || u.role === "league";
/** A tagger: country-scoped like a federation seat, but reaches only the tagging routes (see taggingCountryFilter below). */
export const isTagger = (u: AuthUser) => u.role === "tagger";

export function assertCapability(u: AuthUser, cap: Capability) {
  if (!hasCapability(u, cap)) throw forbidden();
}

export interface ActiveDelegation {
  id: string;
  federationId: string;
  leagueId: string;
  competitionId: string;
  countryCode: string;
  actions: string[];
  payerType: "federation" | "league";
  payerId: string;
}

/**
 * Checks whether `leagueId` holds an active, in-window delegation for `competitionId`
 * covering `action`. Returns the delegation row if valid, else null.
 */
export async function getActiveDelegation(
  db: D1Database,
  leagueId: string,
  competitionId: string,
  action?: string,
  atDate?: string,
): Promise<ActiveDelegation | null> {
  const day = (atDate ?? new Date().toISOString()).slice(0, 10);
  const row = await db
    .prepare(
      `SELECT id, federation_id, league_id, competition_id, country_code, actions, payer_type, payer_id
         FROM competition_delegations
        WHERE league_id = ? AND competition_id = ? AND status = 'active'
          AND effective_from <= ? AND (effective_to IS NULL OR effective_to >= ?)
        ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(leagueId, competitionId, day, day)
    .first<{
      id: string;
      federation_id: string;
      league_id: string;
      competition_id: string;
      country_code: string;
      actions: string;
      payer_type: "federation" | "league";
      payer_id: string;
    }>();
  if (!row) return null;
  let actions: string[] = [];
  try {
    const parsed = JSON.parse(row.actions);
    if (Array.isArray(parsed)) actions = parsed.filter((x): x is string => typeof x === "string");
  } catch {
    actions = [];
  }
  if (action && !actions.includes(action)) return null;
  return {
    id: row.id,
    federationId: row.federation_id,
    leagueId: row.league_id,
    competitionId: row.competition_id,
    countryCode: row.country_code,
    actions,
    payerType: row.payer_type,
    payerId: row.payer_id,
  };
}

/**
 * The only requests a tagger may make once signed in (docs/api-contract.md, "tagger role"): read matches and the
 * event taxonomy, log or remove a decision, and keep their own notification inbox. Path is relative to `/api/v1`.
 * Everything else is closed to them here, in one place, instead of relying on every route to remember to exclude them.
 */
export function taggerMayReach(method: string, path: string): boolean {
  const p = path.replace(/\/+$/, "");
  if (/^\/notifications(\/[^/]+(\/read)?)?$/.test(p)) return true;
  if (method === "GET") return p === "/matches" || /^\/matches\/[^/]+$/.test(p);
  if (method === "POST") return /^\/matches\/[^/]+\/decisions$/.test(p);
  if (method === "DELETE") return /^\/matches\/[^/]+\/decisions\/[^/]+$/.test(p);
  return false;
}

/** Continental ties (country code `CAF`) belong to the platform administrator, not to any one federation. */
export const CONTINENTAL = "CAF";

/** May this user run things in this country? Admin: any; federation: only its own; referee: none. */
export function inCountry(u: AuthUser, countryCode: string | null | undefined): boolean {
  if (u.role === "admin") return true;
  return u.role === "federation" && !!countryCode && countryCode !== CONTINENTAL && u.country === countryCode;
}

export function assertCountry(u: AuthUser, countryCode: string | null | undefined, what = "Resource") {
  // 404, not 403: a federation must not learn that another country's record exists
  if (!inCountry(u, countryCode)) throw u.role === "referee" ? forbidden() : notFound(what);
}

/** SQL fragment + params that confine a query to what the caller may see, on a column holding a country code. */
export function countryFilter(u: AuthUser, column: string): { sql: string; params: string[] } {
  if (u.role === "admin") return { sql: "1 = 1", params: [] };
  if (u.role === "federation" && u.country) return { sql: `${column} = ?`, params: [u.country] };
  return { sql: "1 = 0", params: [] };
}

/**
 * Country scope for the tagging feature only — mirrors `countryFilter`'s shape exactly, but is never used by
 * any other route, so widening what a tagger may touch here can never leak into officials, payments,
 * discipline, training, teams, competitions, federations, the outbox or the audit log (all of which call the
 * generic `countryFilter`/`inCountry`, left untouched for every role including tagger).
 */
export function taggingCountryFilter(u: AuthUser, column: string): { sql: string; params: string[] } {
  if (u.role === "admin") return { sql: "1 = 1", params: [] };
  if ((u.role === "federation" || u.role === "tagger") && u.country) return { sql: `${column} = ?`, params: [u.country] };
  return { sql: "1 = 0", params: [] };
}

/**
 * `assertCountry`'s tagging-only counterpart — see `taggingCountryFilter` for why this is separate.
 * Same 404-not-403 rule: a tagger from one country must not learn that a match in another exists.
 */
export function assertTaggingCountry(u: AuthUser, countryCode: string | null | undefined, what = "Match") {
  const ok = u.role === "admin" || ((u.role === "federation" || u.role === "tagger") && !!countryCode && countryCode !== CONTINENTAL && u.country === countryCode);
  if (!ok) throw u.role === "referee" ? forbidden() : notFound(what);
}

/** The country a request is scoped to: a federation/league's own, or whatever an admin asked for (null = all). */
export function scopeCountry(u: AuthUser, requested?: string | null): string | null {
  if (u.role === "federation" || u.role === "league") return u.country;
  return requested || null;
}

/**
 * Load an official's country and decide whether the caller may read / act on them.
 * A referee reaches only their own file; a federation seat only officials of its country.
 */
export async function officialAccess(db: D1Database, u: AuthUser, officialId: string) {
  const row = await db.prepare("SELECT id, country_code FROM officials WHERE id = ?").bind(officialId).first<{ id: string; country_code: string }>();
  if (!row) throw notFound("Official");
  const own = u.role === "referee" && u.officialId === officialId;
  const managed = inCountry(u, row.country_code);
  const leagueRead = isLeague(u) && !!u.country && row.country_code === u.country;
  return { countryCode: row.country_code, own, managed, canRead: own || managed || leagueRead, canAct: own || managed };
}

export async function assertReadOfficial(db: D1Database, u: AuthUser, officialId: string) {
  const a = await officialAccess(db, u, officialId);
  if (!a.canRead) throw u.role === "referee" ? forbidden() : notFound("Official");
  return a;
}

export const assertActFor = assertReadOfficial;

/** Account (if any) that belongs to an official, with the contact details notifications go to. */
export async function accountOf(db: D1Database, officialId: string) {
  return db
    .prepare(
      `SELECT u.id AS userId, COALESCE(o.email, u.email) AS email, o.phone AS phone, u.preferred_language AS locale
         FROM officials o LEFT JOIN users u ON u.official_id = o.id AND u.is_active = 1 WHERE o.id = ?`,
    )
    .bind(officialId)
    .first<{ userId: string | null; email: string | null; phone: string | null; locale: string | null }>();
}
