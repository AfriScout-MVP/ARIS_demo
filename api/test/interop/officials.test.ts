import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { addOfficial, api, png, sql } from "../helpers";

const TOKEN = "interop-test-token-0123456789";
const auth = { authorization: `Bearer ${TOKEN}` };
const get = (path: string, headers: Record<string, string> = auth) => api("GET", `/api/v1/interop${path}`, { headers });

describe("service API for NAFCORA", async () => {
  await addOfficial("io-1", "IOA");
  await addOfficial("io-2", "IOA", { kind: "assistant" });
  await addOfficial("io-3", "IOB");
  await addOfficial("io-out", "IOZ"); // a country the token is not granted
  // one portrait, stored the way the app stores it
  const bytes = png();
  await env.MEDIA.put("photos/io-1.png", bytes);
  await sql(
    "INSERT INTO media_assets (id, kind, visibility, r2_key, filename, content_type, size, sha256, owner_type, owner_id) VALUES ('med-io-1','photo','private','photos/io-1.png','io-1.png','image/png',?,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','official','io-1')",
    bytes.byteLength,
  ).run();
  await sql("UPDATE officials SET photo_media_id = 'med-io-1', gender = 'female' WHERE id = 'io-1'").run();

  it("refuses a missing, wrong or non-bearer credential, and never mistakes a user session for it", async () => {
    expect((await get("/officials", {})).status).toBe(401);
    expect((await get("/officials", { authorization: "Bearer nope" })).status).toBe(401);
    expect((await get("/officials", { authorization: TOKEN })).status).toBe(401);
    expect((await api("POST", "/api/v1/interop/officials", { headers: auth })).status).toBe(401); // read-only: no write route exists, it falls to the user sign-in gate
  });

  it("lists only the granted countries, never the others, with the fields NAFCORA needs and none it should not", async () => {
    const res = await get("/officials");
    expect(res.status).toBe(200);
    const ids = res.json.items.map((o: { id: string }) => o.id);
    expect(ids).toEqual(["io-1", "io-2", "io-3"]);
    const one = res.json.items[0];
    expect(one).toMatchObject({ id: "io-1", kind: "referee", countryCode: "IOA", gender: "female", grade: "National D1", photo: { contentType: "image/png", path: "/api/v1/interop/officials/io-1/photo" } });
    expect(Object.keys(one)).not.toEqual(expect.arrayContaining(["fitness", "arps", "bio", "photo_media_id"]));
    expect(res.json.items[1].photo).toBeNull();
    expect(res.json.items[1].gender).toBeNull(); // unknown stays unknown
    // asking for a country outside the grant is an empty page, not an error and not the data
    expect((await get("/officials?country=IOZ")).json.items).toEqual([]);
    expect((await get("/officials?country=ioa")).json.items.map((o: { id: string }) => o.id)).toEqual(["io-1", "io-2"]);
  });

  it("paginates by cursor and filters by update time", async () => {
    const first = await get("/officials?limit=2");
    expect(first.json.items).toHaveLength(2);
    expect(first.json.nextCursor).toBe("io-2");
    const second = await get(`/officials?limit=2&cursor=${first.json.nextCursor}`);
    expect(second.json.items.map((o: { id: string }) => o.id)).toEqual(["io-3"]);
    expect(second.json.nextCursor).toBeNull();
    expect((await get("/officials?limit=0")).status).toBe(422);
    await sql("UPDATE officials SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id IN ('io-1','io-2')").run();
    const recent = await get("/officials?updated_since=2021-01-01T00:00:00Z");
    expect(recent.json.items.map((o: { id: string }) => o.id)).toEqual(["io-3"]);
  });

  it("streams the portrait, honours the ETag, and answers 404 outside the grant or without a portrait", async () => {
    const res = await api("GET", "/api/v1/interop/officials/io-1/photo", { headers: auth });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("etag")).toBe('"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"');
    expect((await api("GET", "/api/v1/interop/officials/io-1/photo", { headers: { ...auth, "if-none-match": '"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"' } })).status).toBe(304);
    expect((await get("/officials/io-2/photo")).status).toBe(404);
    expect((await get("/officials/io-out/photo")).status).toBe(404);
    expect((await get("/officials/io-1/photo", {})).status).toBe(401);
  });
});
