-- NexoraMeet runtime schema (SQLite dialect for local/free-tier runs).
-- Mirrors prisma/schema.prisma 1:1. Production target is PostgreSQL:
-- the same tables/columns port directly (TEXT ids, ISO timestamps).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'SUPER_OWNER',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_providers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'api', -- api | oauth | webhook | custom
  base_url TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_connections (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES ai_providers(id),
  label TEXT NOT NULL,
  secret_enc TEXT, -- AES-256-GCM ciphertext, never plaintext
  secret_last4 TEXT, -- display only, for the masked key hint
  base_url TEXT, -- per-connection override (required for custom + webhook)
  models_json TEXT, -- cached model list from the last successful test
  status TEXT NOT NULL DEFAULT 'untested', -- untested | ok | error
  last_checked_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_agents (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  provider_id TEXT REFERENCES ai_providers(id),
  connection_id TEXT REFERENCES ai_connections(id),
  model TEXT,
  avatar TEXT,
  job_title TEXT,
  department_id TEXT REFERENCES departments(id),
  primary_duty TEXT,
  secondary_duty TEXT,
  personality TEXT,
  system_instructions TEXT,
  capabilities TEXT NOT NULL DEFAULT '[]', -- JSON array
  voice_config TEXT, -- JSON { enabled, voiceURI, rate, pitch } (Phase 8)
  memory_enabled INTEGER NOT NULL DEFAULT 1,
  availability TEXT NOT NULL DEFAULT 'available', -- available | busy | offline
  status TEXT NOT NULL DEFAULT 'idle', -- idle | working | in_meeting | stopped
  total_runs INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  total_cost REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_roles (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES ai_agents(id),
  title TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_permissions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL UNIQUE REFERENCES ai_agents(id),
  tools TEXT NOT NULL DEFAULT '[]', -- JSON array of allowed tool ids
  can_message_agents INTEGER NOT NULL DEFAULT 0,
  can_create_tasks INTEGER NOT NULL DEFAULT 0,
  can_use_web INTEGER NOT NULL DEFAULT 0,
  requires_approval INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'open', -- open | directed | task
  objective TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | live | paused | ended
  max_rounds INTEGER NOT NULL DEFAULT 5,
  max_responses INTEGER NOT NULL DEFAULT 50,
  max_duration_sec INTEGER NOT NULL DEFAULT 1800,
  token_budget INTEGER NOT NULL DEFAULT 100000,
  max_concurrent INTEGER NOT NULL DEFAULT 3,
  summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS meeting_members (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES meetings(id),
  agent_id TEXT NOT NULL REFERENCES ai_agents(id),
  joined_at TEXT NOT NULL,
  UNIQUE(meeting_id, agent_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES meetings(id),
  sender_type TEXT NOT NULL, -- owner | agent | system
  sender_id TEXT,
  body TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'message', -- message | agreement | disagreement | challenge | review | summary
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'medium', -- low | medium | high | critical
  status TEXT NOT NULL DEFAULT 'pending', -- pending | assigned | in_progress | under_review | needs_approval | completed | failed | cancelled
  department_id TEXT REFERENCES departments(id),
  deadline TEXT,
  deliverables TEXT,
  requires_approval INTEGER NOT NULL DEFAULT 0,
  workflow TEXT NOT NULL DEFAULT 'parallel', -- sequential | parallel
  depends_on_task_id TEXT REFERENCES tasks(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES ai_agents(id),
  meeting_id TEXT REFERENCES meetings(id),
  task_id TEXT REFERENCES tasks(id),
  status TEXT NOT NULL DEFAULT 'running', -- running | completed | failed | stopped
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0,
  error TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS discussion_rounds (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES meetings(id),
  round_no INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_assignments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  agent_id TEXT NOT NULL REFERENCES ai_agents(id),
  role TEXT NOT NULL DEFAULT 'executor', -- lead | executor | reviewer
  status TEXT NOT NULL DEFAULT 'assigned',
  report TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(task_id, agent_id)
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL, -- agent | shared | meeting
  agent_id TEXT REFERENCES ai_agents(id),
  meeting_id TEXT REFERENCES meetings(id),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS knowledge_files (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mime TEXT,
  size INTEGER NOT NULL DEFAULT 0,
  storage_key TEXT,
  content TEXT, -- uploaded document text (Phase 6); stored in DB, storage_key = 'db'
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  agent_id TEXT REFERENCES ai_agents(id),
  action TEXT NOT NULL,
  detail TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  created_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS usage_logs (
  id TEXT PRIMARY KEY,
  provider_id TEXT REFERENCES ai_providers(id),
  agent_id TEXT REFERENCES ai_agents(id),
  model TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL, -- owner | agent | system
  actor_id TEXT,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
