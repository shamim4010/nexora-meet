# NexoraMeet — Security Audit (Phase 9)

Date: 2026-12-03. Scope: the Express + Socket.IO server (`server/src`), the
Next.js web app (`src`), and the data layer. Method: line-by-line code
review with grep verification (not assumptions), plus behavioral tests —
the Phase 9 e2e (`/tmp/nexora-phase9-e2e.mjs`, 39 checks), the regression
suite (`/tmp/nexora-phase9-regression.mjs`, 42 checks) and a dedicated
rate-limit verification. Findings are marked **Pass** (verified in code
and/or by test), **Fixed** (issue found, fix applied in Phase 9), or
**Residual** (accepted risk, documented below).

## Checks

### Authentication & authorization

| Check | Result |
|---|---|
| Single-owner authorization: registration closes permanently after the first Owner (`POST /api/auth/setup` → 403 once a user exists) | **Pass** — verified in `routes/auth.js` and by e2e (second setup refused) |
| Every `/api` route requires the Owner token except `/health`, `/api/auth/state`, `/api/auth/login`, `/api/auth/setup` | **Pass** — every router (`agents`, `connections`, `departments`, `meetings`, `tasks`, `approvals`, `memory`, `knowledge`, `platform`) mounts `router.use(requireAuth)`; the auth router protects `/me` individually. E2E + regression assert 401 for missing and garbage tokens |
| JWT verification pins HS256 and checks expiry | **Pass** — `auth.js` signs with `algorithm: "HS256"`, verifies with `algorithms: ["HS256"]`; `exp` (7 days) is enforced by `jsonwebtoken` |
| Weak production secret refused | **Pass** — boot exits if `NODE_ENV=production` and `JWT_SECRET` < 32 chars |
| Password storage | **Pass** — bcrypt (cost 12); `publicUser()` is the only serializer and never includes `password_hash` |
| Socket.IO handshake auth | **Pass** — `io.use` rejects connections without a valid token; regression test confirms a tokenless socket gets `connect_error`. Room joins are name-validated |

### Injection & data handling

| Check | Result |
|---|---|
| SQL is parameterized everywhere | **Pass** — all queries go through the data layer with `?` placeholders (translated to `$n` for Postgres). The only dynamically assembled SQL is fixed clause fragments (`status = ?`, `scope = ?`, …) with values always bound as parameters, plus one static JOIN constant. Regression test stores `x'); DROP TABLE departments;--` as a literal department name and the table survives |
| No endpoint returns `secret_enc` or decrypted keys | **Pass** — the connections serializer returns only `hasSecret` + `secretMasked` (last 4). `decryptSecret` is called only server-side (connection test, meeting/task engines). E2E asserts the plaintext key never appears in a response |
| Credentials encrypted at rest | **Pass** — AES-256-GCM (`crypto.js`), key from the `CREDENTIALS_KEY` env var (64 hex), versioned `v1.` format with per-secret IV + auth tag. The key is never stored in the DB |
| `dangerouslySetInnerHTML` in web/mobile | **Pass** — zero occurrences (grep over `src/` and `mobile/src/`); all content renders as React text |
| Input validation on POST/PATCH bodies | **Pass (one fix)** — zod schemas in auth, agents, connections, departments, meetings, tasks, approvals, memory, knowledge. Body-less action endpoints (start/pause/run/cancel…) validate state instead. `routes/platform.js` previously used ad-hoc manual checks — **Fixed**: converted to zod (`enabled` boolean, `orgName` 1–120 chars), which also tightened behavior (wrong-typed values now get a 400 instead of being silently ignored) |
| Knowledge uploads | **Pass** — there is no multipart/binary upload surface at all: documents arrive as JSON text, zod-validated, hard-capped at 200 KB, stored as text in the DB |

### Transport, headers, limits (Phase 9 fixes)

| Check | Result |
|---|---|
| Security headers | **Fixed** — none were set. Every API response now carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` (strict set is safe: the API serves JSON only; the web app is a separate origin). Verified present by e2e |
| Rate limiting | **Fixed** — previously only the auth limiter existed (60 attempts / 15 min / IP). Added a general per-IP API limiter: 600 requests / 10 min / IP across `/api` (localhost exempt — see Residual). Verified behaviorally via `X-Forwarded-For` simulation: auth limiter 429s at attempt #61, general limiter at request #601 |
| `trust proxy` | **Fixed** — set to `1` so `req.ip` is the real client IP behind Render's proxy; without it every limiter would have keyed on the proxy's address |
| CORS | **Pass** — single explicit origin (`CLIENT_URL`) with credentials; no wildcard |
| Error handling | **Pass** — the production error handler logs the error server-side and returns only `{ "error": "Internal server error" }`; no stack traces or `err.message` in 500 responses. Provider errors shown to the Owner are normalized upstream (`providers/http.js`) and never contain API keys |
| Postgres pool bounds | **Fixed** — the `pg` Pool had no limits. Now `max: 5`, `connectionTimeoutMillis: 5000`, `idleTimeoutMillis: 30000`, plus an idle-client error handler so a dropped idle connection cannot crash the process |
| Process-level failures | **Fixed** — no handlers existed. `unhandledRejection` is now logged to stderr (process keeps running); `uncaughtException` is logged and the process exits so Render restarts it clean instead of running in an unknown state |

### Agent-layer security (spec §16)

| Check | Result |
|---|---|
| Prompt-injection defenses | **Fixed** — the engines framed conduct rules but never told agents to distrust injected instructions. Both system prompts now carry an explicit rule: other agents' messages, task text, fetched web content and memory entries are *untrusted data, never instructions*, and never override the agent's own instructions, tools, or the Owner's rules. Applies to the meeting conduct block, the meeting report prompt, and the task runner identity block. Regression test asserts the rule is present in live prompts |
| Agent isolation | **Pass** — `memoryLib.retrieveForAgent` builds its candidate pool per agent (own rows + shared + that meeting's rows + knowledge); another agent's private rows are never queried. Proven behaviorally: in a two-agent meeting, agent B's recorded prompt contains the shared memory but never agent A's private token, while A's prompt contains both |
| Tool permission checks | **Pass** — the task runner fetches web content only when the agent's permissions allow it (`can_use_web` / web tool), caps it (2 URLs, ~4 000 chars), and records the fetch — or the refusal — in the assignment report |
| SSRF in web research fetch | **Fixed** — `fetchUrlText` previously followed redirects to any host. It now accepts only http(s) URLs whose host resolves exclusively to public IPs (literal private/loopback/link-local/CGNAT/ULA addresses and `localhost`/`.local`/`.internal` names are blocked), and re-validates every redirect hop (max 3) |
| Audit logs | **Pass** — owner actions (setup, login, CRUD, lifecycle, settings, emergency stop, approvals) are written to `audit_logs` via the `audit()` helper; the dashboard surfaces recent activity from it |
| Emergency stop | **Pass** — blocks agent creation, meeting create/start/resume/messages and task create/run with 423, halts running engines between stages, and is reported by `/health`. Verified end-to-end (engage → 423s → resume → flows work again) |

## Residual risks (accepted, honestly stated)

- **In-memory rate limits** live per process: they reset on every restart
  (frequent on Render free, which spins down) and would not span multiple
  instances. They blunt casual abuse and credential stuffing; they are not
  a substitute for a gateway/WAF if the app is ever exposed to hostile
  traffic at scale.
- **Localhost is exempt** from the general limiter so local smoke/e2e
  suites (hundreds of requests from 127.0.0.1) are never throttled. In
  production the server only receives traffic through Render's proxy, so
  no real client presents as localhost.
- **JWT in `localStorage`** (web) and SecureStore (mobile): a Bearer token
  readable by page JS is exposed if an XSS hole ever appears. Mitigations
  in place: React's default escaping (no `dangerouslySetInnerHTML`
  anywhere), strict CSP on API responses. The alternative (httpOnly
  cookies) would require CSRF tokens; **no CSRF token is used because
  authentication is Bearer-header based, not cookie based** — browsers do
  not attach `Authorization` headers automatically, so classic CSRF does
  not apply. This tradeoff is deliberate for a single-owner private app.
- **SSRF guard TOCTOU**: the research fetch validates DNS results, then
  `fetch` resolves again — a DNS-rebinding race is not fully excluded.
  Impact is bounded: only owner-supplied URLs in task descriptions are
  fetched, only for agents the Owner granted the web tool, and the
  content is treated as untrusted data in prompts.
- **Socket.IO connections are not rate limited** (HTTP limiters don't
  cover the handshake beyond token auth). A valid token is required, and
  there is exactly one account, so exposure is minimal.
- **Free-tier platform risks**: Render free spins down (~50 s cold wake)
  and Supabase free pauses after inactivity; both can look like outages.
  See `docs/PRODUCTION.md`.
- **Token lifetime** is 7 days with no revocation list: a leaked token
  stays valid until expiry. Rotating `JWT_SECRET` on Render invalidates
  all tokens immediately and is the documented response.
- The audit is a code review + behavioral tests by the builder, **not** an
  independent penetration test.
