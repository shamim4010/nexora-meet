import { all, get, run, uid, now } from "./db/index.js";

// Memory & knowledge retrieval core (Phase 6).
//
// Three scopes with hard access rules:
// - scope 'agent'   — private to one agent; only that agent (with memory
//                     enabled) and the Owner ever see it.
// - scope 'shared'  — the whole council may use it.
// - scope 'meeting' — belongs to one meeting; agents see it only in the
//                     context of that meeting.
// Uploaded knowledge files join retrieval as scope 'knowledge'.
//
// Retrieval is keyword relevance (weighted title/content matches plus a
// small recency tiebreak) — deliberately no vector search yet. Memory is
// a per-agent opt-in: an agent with memory_enabled = 0 receives no
// memory context at all.

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "is", "are", "was", "were",
  "be", "been", "it", "its", "this", "that", "these", "those", "as", "at", "by", "from", "we", "you",
  "they", "he", "she", "our", "your", "their", "his", "her", "not", "no", "do", "does", "did", "will",
  "would", "can", "could", "should", "has", "have", "had", "all", "any", "each", "per", "via", "into",
  "about", "over", "after", "before", "what", "when", "which", "who", "how", "why", "please",
]);

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

function countHits(tokens, querySet) {
  let hits = 0;
  for (const t of tokens) if (querySet.has(t)) hits++;
  return hits;
}

// Weighted keyword score: title matches count 3x, content matches 1x
// (content hits per query are capped so one huge document cannot drown
// everything else). A small recency bonus (< 0.5) breaks ties between
// equally relevant rows — it is only added when there is at least one
// real match, so an irrelevant recent row still scores exactly 0.
export function scoreMemory(memory, queryTokens) {
  const q = [...new Set(queryTokens || [])];
  if (!q.length) return 0;
  const qset = new Set(q);
  const titleHits = countHits(tokenize(memory.title), qset);
  const contentHits = Math.min(countHits(tokenize(memory.content), qset), 25);
  let score = titleHits * 3 + contentHits;
  if (score > 0) {
    const ts = Date.parse(memory.updated_at || memory.created_at || "");
    if (!Number.isNaN(ts)) {
      const ageDays = Math.max(0, (Date.now() - ts) / 86400000);
      score += 0.5 / (1 + ageDays);
    }
  }
  return score;
}

// ---------- candidates ----------

async function knowledgeCandidates() {
  const rows = await all("SELECT * FROM knowledge_files ORDER BY created_at DESC");
  return rows.map((r) => ({
    id: r.id,
    scope: "knowledge",
    agent_id: null,
    meeting_id: null,
    title: r.name,
    content: r.content || "",
    created_at: r.created_at,
    updated_at: r.created_at,
  }));
}

// Rank candidates by relevance to the query. Keeps score > 0 rows; when
// fewer than 2 qualify, the remaining slots are filled with the most
// recent rows from fillFrom (the agent's own + shared + this meeting's
// memories) so a fresh agent still gets its standing context.
function rankCandidates(candidates, query, limit, fillFrom = []) {
  const qTokens = tokenize(query);
  const scored = candidates.map((c) => ({ ...c, score: scoreMemory(c, qTokens) }));
  scored.sort((a, b) => b.score - a.score || String(b.updated_at).localeCompare(String(a.updated_at)));
  const picked = scored.filter((c) => c.score > 0).slice(0, limit);
  if (picked.length < 2) {
    const have = new Set(picked.map((c) => c.scope + ":" + c.id));
    const fill = [...fillFrom].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    for (const f of fill) {
      if (picked.length >= Math.min(2, limit)) break;
      const key = f.scope + ":" + f.id;
      if (have.has(key)) continue;
      have.add(key);
      picked.push({ ...f, score: 0 });
    }
  }
  return picked;
}

function formatBlock(entries, charCap) {
  if (!entries.length) return "";
  const lines = ["Relevant memory:"];
  let used = lines[0].length;
  for (const e of entries) {
    const prefix = `- [${e.scope}] ${e.title}: `;
    const room = charCap - used - 1 - prefix.length; // 1 for the newline
    if (room <= 0) break;
    const content = String(e.content || "").replace(/\s+/g, " ").trim();
    if (!content) continue;
    const snippet = content.length > room ? content.slice(0, Math.max(0, room - 1)) + "…" : content;
    const line = prefix + snippet;
    lines.push(line);
    used += 1 + line.length;
  }
  return lines.length > 1 ? lines.join("\n") : "";
}

// ---------- retrieval ----------

// Memory context for one agent run. Returns a compact context block
// ("" when there is nothing the agent may see). The agent only ever
// receives: its own private rows, shared rows, this meeting's rows
// (when meetingId is given) and knowledge files — never another agent's
// private memory. memory_enabled = 0 means no context at all.
export async function retrieveForAgent({ agent, query, meetingId = null, limit = 5, charCap = 4000 }) {
  if (!agent || !agent.id || !agent.memory_enabled) return "";
  const own = await all("SELECT * FROM memories WHERE scope = 'agent' AND agent_id = ?", agent.id);
  const shared = await all("SELECT * FROM memories WHERE scope = 'shared'");
  const meeting = meetingId
    ? await all("SELECT * FROM memories WHERE scope = 'meeting' AND meeting_id = ?", meetingId)
    : [];
  const knowledge = await knowledgeCandidates();
  const picked = rankCandidates([...own, ...shared, ...meeting, ...knowledge], query, limit, [...own, ...shared, ...meeting]);
  return formatBlock(picked, charCap);
}

// Owner view: no access filtering. With a query, rows come back ranked
// by relevance with their score attached; filters narrow the pool first.
export async function retrieveForOwner({ q = "", scope = null, agentId = null, meetingId = null } = {}) {
  const clauses = [];
  const params = [];
  if (scope) { clauses.push("scope = ?"); params.push(scope); }
  if (agentId) { clauses.push("agent_id = ?"); params.push(agentId); }
  if (meetingId) { clauses.push("meeting_id = ?"); params.push(meetingId); }
  const rows = await all(
    `SELECT * FROM memories ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""} ORDER BY updated_at DESC`,
    ...params
  );
  if (!q) return rows;
  const qTokens = tokenize(q);
  return rows
    .map((r) => ({ ...r, score: Math.round(scoreMemory(r, qTokens) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score || String(b.updated_at).localeCompare(String(a.updated_at)));
}

// ---------- auto-capture ----------

// When a meeting's final report is stored, file it as that meeting's
// memory. Idempotent: an existing row for the same meeting + title is
// left alone. Never throws — safe to fire from the meeting engine.
export async function captureMeetingMemory(meetingId) {
  try {
    const meeting = await get("SELECT * FROM meetings WHERE id = ?", meetingId);
    if (!meeting || !meeting.summary) return;
    const title = `Meeting report: ${meeting.title}`;
    const existing = await get(
      "SELECT id FROM memories WHERE scope = 'meeting' AND meeting_id = ? AND title = ?",
      meetingId, title
    );
    if (existing) return;
    const t = now();
    await run(
      "INSERT INTO memories (id, scope, agent_id, meeting_id, title, content, created_at, updated_at) VALUES (?, 'meeting', NULL, ?, ?, ?, ?, ?)",
      uid(), meetingId, title, meeting.summary, t, t
    );
  } catch {
    // auto-capture must never break the meeting flow
  }
}

// When a task completes, file its verified result as shared council
// memory so future work can build on it. Idempotent via the "Task ID:"
// marker on the first content line. Never throws.
export async function captureTaskMemory(taskId) {
  try {
    const task = await get("SELECT * FROM tasks WHERE id = ?", taskId);
    if (!task || task.status !== "completed") return;
    const marker = `Task ID: ${taskId}`;
    const existing = await get("SELECT id FROM memories WHERE scope = 'shared' AND content LIKE ?", `${marker}%`);
    if (existing) return;
    const rows = await all(
      `SELECT ta.report, a.display_name
       FROM task_assignments ta JOIN ai_agents a ON a.id = ta.agent_id
       WHERE ta.task_id = ? AND ta.report IS NOT NULL AND ta.report <> ''
       ORDER BY ta.created_at ASC`,
      taskId
    );
    const parts = [marker];
    if (task.deliverables) parts.push(`Deliverables:\n${task.deliverables}`);
    for (const r of rows) parts.push(`--- ${r.display_name} ---\n${r.report}`);
    const content = parts.join("\n\n").slice(0, 8000);
    const t = now();
    await run(
      "INSERT INTO memories (id, scope, agent_id, meeting_id, title, content, created_at, updated_at) VALUES (?, 'shared', NULL, NULL, ?, ?, ?, ?)",
      uid(), `Task result: ${task.title}`, content, t, t
    );
  } catch {
    // auto-capture must never break the task flow
  }
}
