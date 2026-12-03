# NexoraMeet

**Your AI. Your Team. Your Rules.**

NexoraMeet is a private multi-agent AI council platform. One human Owner (CEO) builds an
organization of AI agents from different providers — OpenAI, Google Gemini, Anthropic Claude,
DeepSeek and custom providers — gives each agent a department, job title, duties, personality
and permission boundary, then runs council meetings and assigns tasks. The Owner always has
the final decision.

> Status: **Phase 1 complete** — foundation, single-Owner authentication, dashboard, agent
> profiles, departments, provider registry, settings with emergency stop, full database
> schema. See "Roadmap" below for what each later phase adds.

## Stack (JavaScript only)

- **Web:** Next.js 14 (App Router) + Tailwind CSS
- **Backend:** Node.js + Express + Socket.IO (modular routes)
- **Database:** SQLite via Node's built-in `node:sqlite` for zero-cost local/free-tier runs.
  The canonical schema lives in `server/prisma/schema.prisma` (PostgreSQL target) and is
  mirrored 1:1 in `server/src/db/schema.sql`; production can switch to PostgreSQL + Prisma
  without changing table or column names.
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

## Project layout

```
src/                 Next.js web app (landing, login, setup, owner panel)
server/
  prisma/schema.prisma   Canonical data model (21 tables, PostgreSQL target)
  src/index.js           Express + Socket.IO bootstrap
  src/auth.js            JWT issue/verify, password hashing, auth guard
  src/seed.js            Default departments (8) + providers (6)
  src/db/                SQLite connection, schema.sql, audit + settings helpers
  src/routes/            auth, departments, agents, platform (providers, stats, settings)
docs/                    API, deployment and security notes
```

## Roadmap (from the master spec)

- ✅ **Phase 1 — Foundation:** repo, backend, frontend, DB schema, Owner auth, dashboard
- ⬜ **Phase 2 — Provider connections:** encrypted API keys, model lists, connection tests
- 🔶 **Phase 3 — Agent organization:** profiles/departments/permissions live; roles UI next
- ⬜ **Phase 4 — Meeting engine:** rooms, orchestration, bounded discussions, final reports
- ⬜ **Phase 5 — Task automation:** assignments, workflows, tool execution, approvals
- ⬜ **Phase 6 — Memory:** agent/shared/meeting memory, knowledge uploads, retrieval
- ⬜ **Phase 7 — Android:** React Native + Expo app on the same API
- ⬜ **Phase 8 — Voice:** STT/TTS, per-agent voices
- ⬜ **Phase 9 — Production:** security audit, tests, monitoring, PostgreSQL migration

## Security rules baked in from day one

- No public registration — exactly one Owner account can ever be created.
- Provider secrets are only ever stored server-side, encrypted (AES-256-GCM); never in the
  browser, logs, or the mobile app.
- Agents cannot modify their own permissions or Owner settings.
- Sensitive agent actions require Owner approval; everything is audit-logged.
- One-click **Emergency Stop** halts all agent activity immediately.
