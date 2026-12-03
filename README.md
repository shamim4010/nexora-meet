# NexoraMeet

**Your AI. Your Team. Your Rules.**

NexoraMeet is a private multi-agent AI council platform. One human Owner (CEO) builds an
organization of AI agents from different providers — OpenAI, Google Gemini, Anthropic Claude,
DeepSeek and custom providers — gives each agent a department, job title, duties, personality
and permission boundary, then runs council meetings and assigns tasks. The Owner always has
the final decision.

> Status: **All 9 phases complete.** Foundation, provider connections, agent organization,
> meeting engine, task automation with approvals, memory & knowledge, an Android app,
> voice, and the Phase 9 production pass (security audit, integration + load tests,
> monitoring, docs). See "Roadmap" below and `docs/PRODUCTION.md` for operations.

## Stack (JavaScript only)

- **Web:** Next.js 14 (App Router) + Tailwind CSS
- **Backend:** Node.js + Express + Socket.IO (modular routes, in-process meeting/task engines)
- **Database:** Dual-engine data layer (`server/src/db/index.js`) over one schema
  (`server/src/db/schema.sql`): **PostgreSQL** via `pg` when `DATABASE_URL` is set
  (production: Supabase), otherwise a local **SQLite** file via Node's built-in
  `node:sqlite` (development). `server/prisma/schema.prisma` mirrors the model.
- **Android:** React Native + Expo app in `mobile/`, talking to the same API.
- **Auth:** Single-Owner account, bcrypt password hashing, HS256 JWT (7 days).

## Quick start (local)

```bash
# 1) Backend
cd server
cp .env.example .env        # set JWT_SECRET to a long random value
npm install
npm start                   # http://localhost:4000  (database auto-creates + seeds)

# 2) Frontend (new terminal, repo root)
cp .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:4000
npm install
npm run dev                 # http://localhost:3000
```

Open http://localhost:3000 — on first run you are taken to **Owner setup**. Create the single
Owner account; registration then closes permanently.

Production deployment (Vercel + Render + Supabase), environment variables, rollback and
backups: see `docs/DEPLOYMENT.md`. Monitoring and costs: `docs/PRODUCTION.md`.
Security posture: `docs/SECURITY_AUDIT.md`.

## Project layout

```
src/                 Next.js web app (landing, login, setup, owner panel — 16 routes)
server/
  prisma/schema.prisma   Canonical data model (21 tables, PostgreSQL target)
  src/index.js           Express + Socket.IO bootstrap, security headers, rate limits, /health
  src/auth.js            JWT issue/verify, password hashing, auth guard
  src/crypto.js          AES-256-GCM encryption for provider secrets
  src/seed.js            Default departments (8) + providers (6)
  src/db/                Dual-engine data layer (Postgres/SQLite), schema.sql, audit + settings
  src/providers/         OpenAI-compatible, Claude, Gemini and webhook adapters
  src/orchestrator.js    Meeting engine (bounded rounds, final reports)
  src/taskRunner.js      Task engine (lead/executor/reviewer, approvals gate)
  src/memoryLib.js       Scoped memory retrieval (agent / shared / meeting) + knowledge
  src/routes/            auth, departments, agents, connections, meetings, tasks,
                         approvals, memory, knowledge, platform (providers, stats, settings)
mobile/              Expo Android app (see mobile/README.md)
docs/                API, deployment, production and security-audit notes
```

## Roadmap (from the master spec)

- ✅ **Phase 1 — Foundation:** repo, backend, frontend, DB schema, Owner auth, dashboard
- ✅ **Phase 2 — Provider connections:** encrypted API keys, model lists, connection tests
- ✅ **Phase 3 — Agent organization:** profiles, departments, permissions, clone
- ✅ **Phase 4 — Meeting engine:** rooms, orchestration, bounded discussions, final reports
- ✅ **Phase 5 — Task automation:** assignments, sequential/parallel workflows, peer review, approvals
- ✅ **Phase 6 — Memory:** agent/shared/meeting memory, knowledge uploads, relevance retrieval
- ✅ **Phase 7 — Android:** React Native + Expo app on the same API
- ✅ **Phase 8 — Voice:** browser STT/TTS, per-agent voice config, mobile TTS
- ✅ **Phase 9 — Production:** security audit + hardening, e2e/load tests, monitoring, docs

## Security rules baked in from day one

- No public registration — exactly one Owner account can ever be created.
- Provider secrets are only ever stored server-side, encrypted (AES-256-GCM); never in the
  browser, logs, or the mobile app.
- Agents cannot modify their own permissions or Owner settings.
- Agent outputs and fetched web content are treated as untrusted data, never instructions.
- Sensitive agent actions require Owner approval; everything is audit-logged.
- One-click **Emergency Stop** halts all agent activity immediately.
- Phase 9 hardening: security headers, per-IP rate limits, SSRF guard on web research,
  bounded Postgres pool. Full detail in `docs/SECURITY_AUDIT.md`.
