import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

// Dual-engine data layer with one async interface:
// - DATABASE_URL set  -> PostgreSQL (Neon in production). SQL is written
//   once with ? placeholders and translated to $1..$n here.
// - DATABASE_URL unset -> local SQLite file (development only).
// The schema (schema.sql) is valid in both engines.
const here = dirname(fileURLToPath(import.meta.url));
const usePg = !!process.env.DATABASE_URL;

let pool = null;
let sqlite = null;

if (usePg) {
  const { default: pg } = await import("pg");
  // Postgres returns int8/numeric as strings by default; the app expects
  // numbers (SQLite semantics), so parse them.
  pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
  pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
  pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    // Phase 9 hardening: cap the pool (Supabase free tier has a small
    // connection budget) and fail fast when the DB is unreachable instead
    // of letting requests hang on a dead connection.
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  });
  pool.on("error", (err) => {
    // Idle-client errors must not crash the process; the next query will
    // surface a real failure if the DB is actually down.
    console.error("[db] idle client error:", err && err.message ? err.message : err);
  });
} else {
  const { DatabaseSync } = await import("node:sqlite");
  const dataDir = join(here, "..", "..", "data");
  mkdirSync(dataDir, { recursive: true });
  const dbPath = process.env.DATABASE_FILE || join(dataDir, "nexora.db");
  sqlite = new DatabaseSync(dbPath);
}

function translate(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

export async function run(sql, ...params) {
  if (pool) {
    const r = await pool.query(translate(sql), params);
    return { changes: r.rowCount };
  }
  return sqlite.prepare(sql).run(...params);
}

export async function get(sql, ...params) {
  if (pool) {
    const r = await pool.query(translate(sql), params);
    return r.rows[0];
  }
  return sqlite.prepare(sql).get(...params);
}

export async function all(sql, ...params) {
  if (pool) {
    const r = await pool.query(translate(sql), params);
    return r.rows;
  }
  return sqlite.prepare(sql).all(...params);
}

export async function initDb() {
  const sql = readFileSync(join(here, "schema.sql"), "utf8");
  if (pool) {
    await pool.query(sql);
    // Phase 2 columns, for databases created before they existed.
    for (const ddl of [
      "ALTER TABLE ai_connections ADD COLUMN IF NOT EXISTS secret_last4 TEXT",
      "ALTER TABLE ai_connections ADD COLUMN IF NOT EXISTS base_url TEXT",
      "ALTER TABLE ai_connections ADD COLUMN IF NOT EXISTS models_json TEXT",
      "ALTER TABLE ai_connections ADD COLUMN IF NOT EXISTS last_error TEXT",
      // Phase 5 columns (task workflow + dependencies).
      "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS workflow TEXT NOT NULL DEFAULT 'parallel'",
      "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS depends_on_task_id TEXT",
      // Phase 6 column (uploaded knowledge text lives in the DB).
      "ALTER TABLE knowledge_files ADD COLUMN IF NOT EXISTS content TEXT",
      // Phase 8 column (per-agent voice configuration).
      "ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS voice_config TEXT",
    ]) {
      await pool.query(ddl);
    }
  } else {
    sqlite.exec(sql);
    const cols = sqlite.prepare("PRAGMA table_info(ai_connections)").all().map((c) => c.name);
    const add = (name, ddl) => {
      if (!cols.includes(name)) sqlite.exec(`ALTER TABLE ai_connections ADD COLUMN ${ddl}`);
    };
    add("secret_last4", "secret_last4 TEXT");
    add("base_url", "base_url TEXT");
    add("models_json", "models_json TEXT");
    add("last_error", "last_error TEXT");
    // Phase 5 columns (task workflow + dependencies).
    const taskCols = sqlite.prepare("PRAGMA table_info(tasks)").all().map((c) => c.name);
    const addTask = (name, ddl) => {
      if (!taskCols.includes(name)) sqlite.exec(`ALTER TABLE tasks ADD COLUMN ${ddl}`);
    };
    addTask("workflow", "workflow TEXT NOT NULL DEFAULT 'parallel'");
    addTask("depends_on_task_id", "depends_on_task_id TEXT");
    // Phase 6 column (uploaded knowledge text lives in the DB).
    const knowledgeCols = sqlite.prepare("PRAGMA table_info(knowledge_files)").all().map((c) => c.name);
    if (!knowledgeCols.includes("content")) sqlite.exec("ALTER TABLE knowledge_files ADD COLUMN content TEXT");
    // Phase 8 column (per-agent voice configuration).
    const agentCols = sqlite.prepare("PRAGMA table_info(ai_agents)").all().map((c) => c.name);
    if (!agentCols.includes("voice_config")) sqlite.exec("ALTER TABLE ai_agents ADD COLUMN voice_config TEXT");
  }
}

// Lightweight liveness probe for /health: one trivial query with a
// short timeout, so a dead database reports "error" quickly instead of
// hanging the health check.
export async function pingDb(timeoutMs = 2500) {
  try {
    if (pool) {
      await Promise.race([
        pool.query("SELECT 1"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("db ping timeout")), timeoutMs)),
      ]);
    } else {
      sqlite.prepare("SELECT 1").get();
    }
    return true;
  } catch {
    return false;
  }
}

export const uid = () => randomUUID();
export const now = () => new Date().toISOString();

export async function audit(actor, actorId, action, detail) {
  try {
    await run(
      "INSERT INTO audit_logs (id, actor, actor_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      uid(), actor, actorId || null, action, detail || null, now()
    );
  } catch {
    // audit must never break the request path
  }
}

export async function getSetting(key, fallback) {
  const row = await get("SELECT value FROM app_settings WHERE key = ?", key);
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  await run(
    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key, value
  );
}
