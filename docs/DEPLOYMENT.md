# Deployment Guide

The live architecture is three free-tier services wired together by git
pushes and environment variables. This document describes what is actually
deployed (Phase 9 state), not the original plan.

## Components

| Piece | Service | Source |
|---|---|---|
| Web app (Next.js) | Vercel | repo root |
| API + Socket.IO server (Express) | Render web service, root dir `server` | `server/` |
| Database (PostgreSQL) | Supabase (Singapore) | reached via `DATABASE_URL` |
| Android app | Expo (EAS / Expo Go) | `mobile/` — see `mobile/README.md` |

## Environment variables (names only — never commit values)

### Render (server)

- `PORT` — provided by Render.
- `CLIENT_URL` — the Vercel frontend URL (CORS origin).
- `JWT_SECRET` — 32+ random characters; signs Owner tokens. Required.
- `CREDENTIALS_KEY` — 64 hex characters; AES-256 key for provider secrets.
- `DATABASE_URL` — Supabase Postgres connection string. When set, the
  server uses Postgres; when absent it falls back to the local SQLite
  file (development behavior).

### Vercel (web)

- `NEXT_PUBLIC_API_URL` — the Render server URL.
- `NEXT_PUBLIC_SOCKET_URL` — same server URL.

## Deploy flow

1. Push to `main` on GitHub.
2. Vercel rebuilds the web app automatically; Render rebuilds and
   restarts the server automatically.
3. On boot the server runs `initDb()` (creates/migrates tables in place)
   and `seed()` (departments + providers, only when empty), then serves.
4. Verify: `GET /health` on the server URL returns
   `{ "ok": true, "db": "ok", ... }` (see `docs/PRODUCTION.md`).

Free-tier notes: Render spins the server down when idle (~50 s cold
wake); Supabase pauses after ~1 week of inactivity (unpause in its
dashboard). Both are expected behavior, not outages.

## Rollback

- **Code rollback**: revert the bad commit on `main` and push — Vercel
  and Render redeploy the previous state automatically. (Vercel also
  keeps prior deployments promotable from its dashboard.)
- **Emergency database rollback**: remove `DATABASE_URL` from the Render
  environment and restart the service. The server falls back to its
  local SQLite file — the app comes back up, but on an **empty,
  freshly seeded database** (the Owner setup opens again). This is a
  break-glass option to escape a broken Postgres state, not a data
  migration path.

## Backups

- **Supabase free has no point-in-time recovery (PITR)** and no
  scheduled backups. Data durability rests on Supabase's own storage.
- **Manual export (the documented path)**: produce a SQL dump of the
  whole database and store it outside Supabase — via the Supabase
  dashboard (**Database → Backups / Database dumps**, where the plan
  offers a download) or, equivalently and always available, with the
  Supabase CLI (`supabase db dump`) or `pg_dump` against the
  `DATABASE_URL` connection string. Take one after any milestone you
  care about.
- Application-level exports: individual meeting transcripts/reports can
  be downloaded as Markdown from the meeting room
  (`GET /api/meetings/:id/export`).
- The SQLite fallback file (`server/data/nexora.db`) exists only on the
  host's disk; on Render's free tier that disk is ephemeral — another
  reason production data belongs in Supabase via `DATABASE_URL`.

## Security checklist before real use

- Strong `JWT_SECRET` and `CREDENTIALS_KEY`, stored only in the hosts'
  env settings — see `server/.env.example` for the full list.
- HTTPS everywhere (Vercel/Render/Supabase provide it by default).
- Create the Owner account immediately after first deploy — setup stays
  open until the first Owner exists.
- Full audit: `docs/SECURITY_AUDIT.md`.
