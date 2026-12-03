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

## Provider Connections (Phase 2)
- `GET    /api/connections` — all connections (secrets are never returned, only a masked `••••••••1234` hint)
- `POST   /api/connections` `{ providerId, label, apiKey, baseUrl }` — the key is stored as AES-256-GCM ciphertext (`CREDENTIALS_KEY`); `baseUrl` is required for the custom provider and for webhooks (the hook URL), optional override otherwise
- `PATCH  /api/connections/:id` `{ label?, apiKey?, baseUrl? }` — replacing the key or URL resets the test status
- `DELETE /api/connections/:id`
- `POST   /api/connections/:id/test` — verifies the connection against the provider (model list, or a ping event for webhooks), caches the model list, and records `ok`/`error` status; failures are returned as data, never a crash

Adapters: OpenAI, DeepSeek and custom providers share the OpenAI-compatible
dialect; Claude uses the Anthropic Messages API; Gemini uses
`generateContent`; webhooks receive `nexora.ping` / `nexora.chat` events.
Every adapter also implements `chat()` with token-usage reporting for the
Phase 4 meeting engine.

## Agent Organization (Phase 3)
- Agent create/update validates its links: an unknown provider, department
  or connection is a 400, and a connection must belong to the agent's
  provider (the provider is derived from the connection when omitted).
- If another agent in the same department already owns the same primary
  duty, the response still succeeds but carries a `warning` field — the
  spec asks for unique responsibilities, and the Owner keeps final say.
- `POST /api/agents/:id/clone` — duplicates an agent's profile and
  permissions as "<name> (Copy)" (blocked while the emergency stop is on).
- The web panel adds an **Organization** page: an org chart of the Owner,
  every department, its agents, and an Unassigned group.
