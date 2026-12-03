# NexoraMeet API (Phase 1)

Base URL: the backend server (default `http://localhost:4000`).
All endpoints except `/health` and `/api/auth/*` (setup/login/state) require
`Authorization: Bearer <JWT>` from Owner login.

## Health
- `GET /health` → `{ ok, app, emergencyStop }`

## Auth (single Owner)
- `GET  /api/auth/state` → `{ ownerExists }`
- `POST /api/auth/setup` `{ name, email, password }` → creates the one Owner; 403 forever after
- `POST /api/auth/login` `{ email, password }` → `{ token, user }`
- `GET  /api/auth/me` → `{ user }`

## Departments
- `GET    /api/departments` (includes agentCount per department)
- `POST   /api/departments` `{ name, description? }`
- `PATCH  /api/departments/:id`
- `DELETE /api/departments/:id` (agents become unassigned)

## Agents
- `GET    /api/agents` (full profile + permissions + usage stats)
- `POST   /api/agents` (blocked with 423 while emergency stop is active)
- `PATCH  /api/agents/:id`
- `DELETE /api/agents/:id`

Agent fields: displayName, providerId, connectionId, model, avatar, jobTitle,
departmentId, primaryDuty, secondaryDuty, personality, systemInstructions,
capabilities[], memoryEnabled, availability, status, permissions{ tools[],
canMessageAgents, canCreateTasks, canUseWeb, requiresApproval }.

## Platform
- `GET   /api/providers` — provider registry with connection/agent counts
- `PATCH /api/providers/:id` `{ enabled }`
- `GET   /api/meetings`, `/api/tasks`, `/api/memories`, `/api/approvals` — read lists (engines land in Phases 4–6)
- `GET   /api/stats` — dashboard aggregates + recent audit activity
- `GET   /api/settings`, `PATCH /api/settings` `{ orgName }`
- `POST  /api/settings/emergency-stop` — halts all agents and runs
- `POST  /api/settings/resume`

## Realtime
Socket.IO on the same port. Connect with `auth: { token }`. Events:
`council:ready`, `council:ping` → `council:pong`. Meeting events arrive in Phase 4.
