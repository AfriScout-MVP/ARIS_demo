import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { ApiError, marks, notFound, parseQuery } from "../lib/http";
import { sha256Hex, timingSafeEqual } from "../lib/crypto";

/**
 * Read-only service API for another federation system (NAFCORA). Not a user session: one bearer token held as a Worker secret
 * (`INTEROP_NAFCORA_TOKEN`), and the countries it may read as a var (`INTEROP_NAFCORA_COUNTRIES`, comma-separated ISO alpha-3).
 * Either unset closes the whole surface. It exposes the register of officials and their portrait, never payments, medical
 * files, assessments or cases. Mounted before the sign-in gate; GET only (no write route exists here), so the same-origin (CSRF) rule does not apply.
 */
export const interop = new Hono<AppEnv>();

const enc = new TextEncoder();

interop.use("*", async (c, next) => {
  const expected = c.env.INTEROP_NAFCORA_TOKEN;
  const presented = c.req.header("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  // Compare digests, so the comparison is constant-time whatever the token's length.
  const ok =
    !!expected &&
    !!presented &&
    timingSafeEqual(enc.encode(await sha256Hex(expected)), enc.encode(await sha256Hex(presented)));
  if (!ok) throw new ApiError(401, "unauthenticated", "A valid service token is required");
  await next();
});

/** The countries this token may read. Empty = none. */
const allowed = (c: { env: { INTEROP_NAFCORA_COUNTRIES?: string } }) =>
  (c.env.INTEROP_NAFCORA_COUNTRIES ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

const MAX_PAGE = 200;

interface Row {
  id: string;
  official_type: "referee" | "assistant";
  matricule: string | null;
  licence_number: string | null;
  full_name: string;
  country_code: string;
  nationality: string | null;
  birth_date: string | null;
  gender: "male" | "female" | null;
  city: string | null;
  region: string | null;
  league: string | null;
  email: string | null;
  phone: string | null;
  grade: string;
  status: string;
  var_qualified: number;
  years_active: number;
  licence_expires_on: string | null;
  suspended_until: string | null;
  updated_at: string;
  photo_media_id: string | null;
  photo_sha256: string | null;
  photo_type: string | null;
  photo_size: number | null;
}

const toDto = (r: Row) => ({
  id: r.id,
  kind: r.official_type,
  matricule: r.matricule,
  licenceNumber: r.licence_number,
  fullName: r.full_name,
  countryCode: r.country_code,
  nationality: r.nationality,
  birthDate: r.birth_date,
  gender: r.gender,
  city: r.city,
  region: r.region,
  league: r.league,
  email: r.email,
  phone: r.phone,
  grade: r.grade,
  status: r.status,
  varQualified: r.var_qualified === 1,
  yearsActive: r.years_active,
  licenceExpiresOn: r.licence_expires_on,
  suspendedUntil: r.suspended_until,
  updatedAt: r.updated_at,
  photo: r.photo_media_id
    ? { sha256: r.photo_sha256, contentType: r.photo_type, size: r.photo_size, path: `/api/v1/interop/officials/${encodeURIComponent(r.id)}/photo` }
    : null,
});

/** Officials of the permitted countries, keyset-paginated by id, optionally only those changed since an instant. */
interop.get("/officials", async (c) => {
  const q = parseQuery(
    c,
    z.object({
      cursor: z.string().max(200).optional(),
      limit: z.coerce.number().int().min(1).max(MAX_PAGE).default(100),
      country: z.string().regex(/^[A-Za-z]{3}$/).optional(),
      updated_since: z
        .string()
        .refine((s) => !Number.isNaN(Date.parse(s)), "Not a date")
        .optional(),
    }),
  );
  const countries = allowed(c);
  const wanted = q.country ? countries.filter((x) => x === q.country!.toUpperCase()) : countries;
  if (wanted.length === 0) return c.json({ items: [], nextCursor: null });

  const where = [`o.country_code IN (${marks(wanted.length)})`];
  const params: (string | number)[] = [...wanted];
  if (q.cursor) {
    where.push("o.id > ?");
    params.push(q.cursor);
  }
  if (q.updated_since) {
    where.push("o.updated_at >= ?");
    params.push(new Date(q.updated_since).toISOString());
  }
  const { results } = await c.env.DB.prepare(
    `SELECT o.id, o.official_type, o.matricule, o.licence_number, o.full_name, o.country_code, o.nationality, o.birth_date, o.gender, o.city,
            o.region, o.league, o.email, o.phone, o.grade, o.status, o.var_qualified, o.years_active, o.licence_expires_on,
            o.suspended_until, o.updated_at, o.photo_media_id,
            m.sha256 AS photo_sha256, m.content_type AS photo_type, m.size AS photo_size
       FROM officials o LEFT JOIN media_assets m ON m.id = o.photo_media_id
      WHERE ${where.join(" AND ")} ORDER BY o.id LIMIT ?`,
  )
    .bind(...params, q.limit + 1)
    .all<Row>();
  const page = results.slice(0, q.limit);
  return c.json({ items: page.map(toDto), nextCursor: results.length > q.limit ? page[page.length - 1]!.id : null });
});

/** The portrait, exactly as stored (JPEG, PNG, WebP, or the demo seed's SVG monogram). */
interop.get("/officials/:id/photo", async (c) => {
  const countries = allowed(c);
  const row = await c.env.DB.prepare(
    `SELECT o.country_code, m.r2_key, m.content_type, m.sha256
       FROM officials o JOIN media_assets m ON m.id = o.photo_media_id WHERE o.id = ?`,
  )
    .bind(c.req.param("id"))
    .first<{ country_code: string; r2_key: string; content_type: string; sha256: string }>();
  if (!row || !countries.includes(row.country_code)) throw notFound("Photo");
  const etag = `"${row.sha256}"`;
  const headers = new Headers({
    "content-type": row.content_type,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cache-control": "private, no-cache",
    etag,
  });
  if (c.req.header("if-none-match") === etag) return new Response(null, { status: 304, headers });
  const obj = await c.env.MEDIA.get(row.r2_key);
  if (!obj) throw notFound("Photo");
  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { status: 200, headers });
});
