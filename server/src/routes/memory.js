import { Router } from "express";
import { z } from "zod";
import { all, get, run, uid, now, audit } from "../db/index.js";
import { requireAuth } from "../auth.js";
import { retrieveForOwner } from "../memoryLib.js";

// Memory & Knowledge (Phase 6): the Owner's view and control surface
// for the three memory scopes plus uploaded knowledge documents.
// Agents never call these routes — their access is enforced inside
// memoryLib.retrieveForAgent.
const router = Router();
router.use(requireAuth);

const SCOPES = ["agent", "shared", "meeting"];

const createBody = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(20000),
  scope: z.enum(SCOPES),
  agentId: z.string().max(64).optional().nullable(),
  meetingId: z.string().max(64).optional().nullable(),
});

const patchBody = z.object({
  title: z.string().min(1).max(200).optional(),
  content: z.string().min(1).max(20000).optional(),
});

async function shapeMemory(r) {
  let agentName = null;
  let meetingTitle = null;
  if (r.agent_id) {
    const a = await get("SELECT display_name FROM ai_agents WHERE id = ?", r.agent_id);
    agentName = a ? a.display_name : null;
  }
  if (r.meeting_id) {
    const m = await get("SELECT title FROM meetings WHERE id = ?", r.meeting_id);
    meetingTitle = m ? m.title : null;
  }
  return {
    id: r.id,
    scope: r.scope,
    agentId: r.agent_id,
    meetingId: r.meeting_id,
    agentName,
    meetingTitle,
    title: r.title,
    content: r.content,
    ...(r.score !== undefined ? { score: r.score } : {}),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function loadMemory(req, res) {
  const row = await get("SELECT * FROM memories WHERE id = ?", req.params.id);
  if (!row) {
    res.status(404).json({ error: "Memory not found" });
    return null;
  }
  return row;
}

// ---- list (with optional relevance search) ----

router.get("/", async (req, res) => {
  const scope = req.query.scope ? String(req.query.scope) : null;
  if (scope && !SCOPES.includes(scope)) return res.status(400).json({ error: "Unknown scope." });
  const rows = await retrieveForOwner({
    q: req.query.q ? String(req.query.q) : "",
    scope,
    agentId: req.query.agentId ? String(req.query.agentId) : null,
    meetingId: req.query.meetingId ? String(req.query.meetingId) : null,
  });
  const memories = [];
  for (const r of rows) memories.push(await shapeMemory(r));
  res.json({ memories });
});

// ---- create ----

router.post("/", async (req, res) => {
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A title, content and a valid scope are required." });
  const d = parsed.data;
  let agentId = null;
  let meetingId = null;
  if (d.scope === "agent") {
    if (!d.agentId) return res.status(400).json({ error: "Agent memory must name the agent it belongs to." });
    if (!(await get("SELECT id FROM ai_agents WHERE id = ?", d.agentId))) {
      return res.status(400).json({ error: "Unknown agent." });
    }
    agentId = d.agentId;
  }
  if (d.scope === "meeting") {
    if (!d.meetingId) return res.status(400).json({ error: "Meeting memory must name the meeting it belongs to." });
    if (!(await get("SELECT id FROM meetings WHERE id = ?", d.meetingId))) {
      return res.status(400).json({ error: "Unknown meeting." });
    }
    meetingId = d.meetingId;
  }
  const id = uid();
  const t = now();
  await run(
    "INSERT INTO memories (id, scope, agent_id, meeting_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    id, d.scope, agentId, meetingId, d.title.trim(), d.content, t, t
  );
  await audit("owner", req.user.sub, "memory.create", `${d.scope} — ${d.title.trim()}`);
  res.status(201).json({ memory: await shapeMemory(await get("SELECT * FROM memories WHERE id = ?", id)) });
});

// ---- detail / update / delete ----

router.get("/:id", async (req, res) => {
  const row = await loadMemory(req, res);
  if (!row) return;
  res.json({ memory: await shapeMemory(row) });
});

router.patch("/:id", async (req, res) => {
  const row = await loadMemory(req, res);
  if (!row) return;
  const parsed = patchBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields; title and content must be non-empty text." });
  const d = parsed.data;
  await run(
    "UPDATE memories SET title = ?, content = ?, updated_at = ? WHERE id = ?",
    d.title !== undefined ? d.title.trim() : row.title,
    d.content !== undefined ? d.content : row.content,
    now(), row.id
  );
  await audit("owner", req.user.sub, "memory.update", row.title);
  res.json({ memory: await shapeMemory(await get("SELECT * FROM memories WHERE id = ?", row.id)) });
});

router.delete("/:id", async (req, res) => {
  const row = await loadMemory(req, res);
  if (!row) return;
  await run("DELETE FROM memories WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "memory.delete", row.title);
  res.json({ ok: true });
});

export default router;

// ---- Knowledge documents ----

export const knowledgeRouter = Router();
knowledgeRouter.use(requireAuth);

const KNOWLEDGE_CAP = 200 * 1024; // 200 KB of text per document

const knowledgeBody = z.object({
  name: z.string().min(1).max(200),
  content: z.string().max(400000),
  mime: z.string().max(120).optional().nullable(),
});

function shapeKnowledge(r, withContent = false) {
  return {
    id: r.id,
    name: r.name,
    mime: r.mime,
    size: r.size,
    storageKey: r.storage_key,
    ...(withContent ? { content: r.content || "" } : {}),
    createdAt: r.created_at,
  };
}

knowledgeRouter.get("/", async (req, res) => {
  const rows = await all("SELECT id, name, mime, size, storage_key, created_at FROM knowledge_files ORDER BY created_at DESC");
  res.json({ files: rows.map((r) => shapeKnowledge(r)) });
});

knowledgeRouter.post("/", async (req, res) => {
  const parsed = knowledgeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A name and text content are required." });
  const d = parsed.data;
  if (!d.content.trim()) return res.status(400).json({ error: "The document content is empty." });
  const size = Buffer.byteLength(d.content, "utf8");
  if (size > KNOWLEDGE_CAP) {
    return res.status(400).json({ error: `Document is too large (${size} bytes); the limit is ${KNOWLEDGE_CAP} bytes of text.` });
  }
  const id = uid();
  await run(
    "INSERT INTO knowledge_files (id, name, mime, size, storage_key, content, created_at) VALUES (?, ?, ?, ?, 'db', ?, ?)",
    id, d.name.trim(), d.mime || "text/plain", size, d.content, now()
  );
  await audit("owner", req.user.sub, "knowledge.create", d.name.trim());
  res.status(201).json({ file: shapeKnowledge(await get("SELECT * FROM knowledge_files WHERE id = ?", id), true) });
});

knowledgeRouter.get("/:id", async (req, res) => {
  const row = await get("SELECT * FROM knowledge_files WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Knowledge file not found" });
  res.json({ file: shapeKnowledge(row, true) });
});

knowledgeRouter.delete("/:id", async (req, res) => {
  const row = await get("SELECT * FROM knowledge_files WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Knowledge file not found" });
  await run("DELETE FROM knowledge_files WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "knowledge.delete", row.name);
  res.json({ ok: true });
});
