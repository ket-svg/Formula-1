# Formula 1 — Cloudflare D1 migration package

The original supplied HTML, index.html, Dockerfile and nginx.conf are retained in their original locations. The D1 schema and Cloudflare Worker are included under migrations/ and src/.

## Deploy
1. `npx wrangler d1 migrations apply formula --remote`
2. `npx wrangler deploy`

D1 database binding is configured in wrangler.toml for database `formula` (ID supplied for this project).

The source HTML is preserved as supplied; this package also includes the Worker/API and schema migration assets.
