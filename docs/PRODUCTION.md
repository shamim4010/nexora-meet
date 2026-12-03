# NexoraMeet — Production Guide (Phase 9)

Day-to-day operations for the live deployment: how to tell whether the
app is healthy, where the logs are, what it costs (nothing today), and
where the free tiers end.

## Live topology

| Piece | Where | Plan |
|---|---|---|
| Web app | Vercel (Next.js) | Free |
| API + Socket.IO server | Render web service, root dir `server` | Free |
| Database | Supabase Postgres (Singapore), via `DATABASE_URL` | Free |
| Android app | Expo project in `mobile/` (same API) | — |

## Monitoring

### Health endpoint

`GET /health` (no auth) returns:

```json
{ "ok": true, "app": "NexoraMeet", "emergencyStop": false, "db": "ok", "uptimeSec": 1234 }
```

- `db` is a real probe: one lightweight query through the data layer
  with a 2.5 s timeout. If it fails, the response is HTTP 503 with
  `"ok": false, "db": "error"`.
- `emergencyStop: true` means the Owner's emergency stop is engaged —
  the app is up, but agents are intentionally halted.
- `uptimeSec` resets on every restart; on Render free, restarts also
  happen on spin-down/wake, so a small number is normal.

### Logs

- **Server logs**: Render dashboard → the `nexora-server` service →
  Logs. The server writes one line per API request
  (`METHOD path status durationMs`, `/health` excluded, no bodies, no
  headers, no tokens), engine/audit events, and `[unhandledRejection]` /
  `[uncaughtException]` / `[db]` diagnostics on stderr.
- **Web logs**: Vercel dashboard → the project → Logs (build + runtime).
- **Database**: Supabase dashboard → project → Database / Logs, for
  storage usage (free tier: 500 MB) and connection health.

### "The app feels down" — check in this order

1. **Wait ~50 seconds and retry.** Render free spins the server down
   when idle; the first request wakes it and can take that long. This
   is the cause almost every time.
2. Open `/health` on the server URL directly. `db: "error"` → check the
   Supabase project (it may be **paused** after ~1 week of inactivity on
   the free plan — unpause it from the Supabase dashboard).
3. `emergencyStop: true` in `/health` → the stop was engaged (Settings
   page → Resume) — not an outage.
4. Render logs: look for `[uncaughtException]` (process restarted) or
   repeated 500s; Vercel logs for frontend errors.

## Load test (local, indicative only)

Measured 2026-12-03 against the real server on a **fresh SQLite DB on
this development VM, single process** (`/tmp/nexora-phase9-load.mjs`).
These numbers describe local behavior only — they are **not** production
capacity claims (production runs Postgres on Supabase behind Render's
proxy, with spin-down cold starts dominating real latency).

| Workload | n | avg | p95 | errors |
|---|---|---|---|---|
| `GET /health` sequential | 100 | 1.3 ms | 1.8 ms | 0 |
| `GET /api/stats` sequential (authed) | 100 | 1.7 ms | 2.3 ms | 0 |
| `GET /health` concurrent | 50 | 31.1 ms | 37.6 ms | 0 |
| `GET /api/stats` concurrent (authed) | 50 | 29.3 ms | 51.4 ms | 0 |

## Cost

**Current monthly cost: $0.** Everything runs on free tiers:

| Service | Free-tier limit that matters |
|---|---|
| Render (server) | Spins down after ~15 min idle (~50 s cold wake); 750 free instance hours/month |
| Supabase (Postgres) | 500 MB database; project pauses after ~1 week of inactivity (manual unpause) |
| Vercel (web) | Hobby bandwidth/build limits — far above this app's usage |

### Cost controls already in the app

- **Meetings are bounded**: max rounds, max responses, max duration and
  a **token budget** per meeting — the engine stops at the first bound
  hit, so a discussion cannot run (or bill) forever.
- **Tasks** record per-run token usage; agents without a working
  connection are skipped instead of retried blindly.
- **Usage accounting**: every provider call writes a `usage_logs` row;
  `/api/stats` and the Analytics page show total tokens and estimated
  cost across the council.
- The only metered spend is the Owner's own provider API keys (OpenAI,
  Gemini, Claude, DeepSeek) — controlled by the bounds above.

### Cheapest step-ups (only if ever needed — nothing is enabled)

1. **Render Starter (~$7/mo)** — removes spin-down/cold wake; the
   single biggest quality-of-life upgrade.
2. **Supabase Pro (~$25/mo)** — no inactivity pause, 8 GB DB, daily
   backups with point-in-time recovery options.
3. **Vercel Pro (~$20/mo)** — only if bandwidth/build limits are ever
   approached; currently unnecessary.
