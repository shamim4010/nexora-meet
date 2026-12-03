import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, "..", "..", "data");
mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DATABASE_FILE || join(dataDir, "nexora.db");
export const db = new DatabaseSync(dbPath);

export function initDb() {
  const sql = readFileSync(join(here, "schema.sql"), "utf8");
  db.exec(sql);
}

export const uid = () => randomUUID();
export const now = () => new Date().toISOString();

export function run(sql, ...params) {
  return db.prepare(sql).run(...params);
}
export function get(sql, ...params) {
  return db.prepare(sql).get(...params);
}
export function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}

export function audit(actor, actorId, action, detail) {
  try {
    run(
      "INSERT INTO audit_logs (id, actor, actor_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      uid(), actor, actorId || null, action, detail || null, now()
    );
  } catch {
    // audit must never break the request path
  }
}

export function getSetting(key, fallback) {
  const row = get("SELECT value FROM app_settings WHERE key = ?", key);
  return row ? row.value : fallback;
}
export function setSetting(key, value) {
  run(
    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key, value
  );
}
