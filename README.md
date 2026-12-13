# ARIS_demo

ARIS — Africa Referee Intelligence System.

* `site/` — the app (Next.js). `npm run build:cloudflare` builds the static export served by the Worker.
* `api/` — the serverless backend (Cloudflare Worker + D1 SQL + R2 media). See [`api/README.md`](api/README.md).
* `.github/workflows/` — CI and the Cloudflare deploy.
