import { Router } from "express";
import { z } from "zod";
import { all, get, run, uid, now, audit, getSetting } from "../db/index.js";
import { requireAuth } from "../auth.js";
import { emitToMeeting } from "../realtime.js";
import { startEngine, stopEngine, endMeeting, runDirectedTurns, insertMessage, shapeMessage } from "../orchestrator.js";
import { parseVoiceConfig } from "./agents.js";

// Meeting Rooms (Phase 4): CRUD + lifecycle + Owner messages + export.
// The discussion itself is run by ../orchestrator.js; this router owns
// state transitions and emits meeting:status on every change.
const router = Router();
router.use(requireAuth);

const MODES = ["open", "directed", "task"];

const limitsShape = {
  maxRounds: z.number().int().min(1).max(20).optional(),
  maxResponses: z.number().int().min(1).max(500).optional(),
  maxDurationSec: z.number().int().min(60).max(86400).optional(),
  tokenBudget: z.number().int().min(1000).max(2000000).optional(),
  maxConcurrent: z.number().int().min(1).max(8).optional(),
};

const createBody = z.object({
  title: z.string().min(1).max(200),
  mode: z.enum(MODES).optional(),
  objective: z.string().max(4000).optional().nullable(),
  agentIds: z.array(z.string().max(64)).max(50).optional(),
  limits: z.object(limitsShape).optional(),
  ...limitsShape, // flat limit fields are accepted too; nested wins
});

const patchBody = z
  .object({
    title: z.string().min(1).max(200).optional(),
    objective: z.string().max(4000).optional().nullable(),
    limits: z.object(limitsShape).optional(),
    ...limitsShape,
  })
  .partial();

const DEFAULT_LIMITS = { maxRounds: 5, maxResponses: 50, maxDurationSec: 1800, tokenBudget: 100000, maxConcurrent: 3 };

function pickLimits(d) {
  const flat = {
    maxRounds: d.maxRounds, maxResponses: d.maxResponses, maxDurationSec: d.maxDurationSec,
    tokenBudget: d.tokenBudget, maxConcurrent: d.maxConcurrent,
  };
  const nested = d.limits || {};
  const out = {};
  for (const k of Object.keys(DEFAULT_LIMITS)) {
    out[k] = nested[k] !== undefined ? nested[k] : flat[k] !== undefined ? flat[k] : DEFAULT_LIMITS[k];
  }
  return out;
}

async function emergencyBlocked(res) {
  if ((await getSetting("emergency_stop", "0")) === "1") {
    res.status(423).json({ error: "Emergency stop is active. Resume from Settings before running meetings." });
    return true;
  }
  return false;
}

function shapeMeeting(r, memberCount, messageCount) {
  return {
    id: r.id,
    title: r.title,
    mode: r.mode,
    objective: r.objective,
    status: r.status,
    maxRounds: r.max_rounds,
    maxResponses: r.max_responses,
    maxDurationSec: r.max_duration_sec,
    tokenBudget: r.token_budget,
    maxConcurrent: r.max_concurrent,
    summary: r.summary,
    memberCount,
    messageCount,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    endedAt: r.ended_at,
  };
}

async function counts(meetingId) {
  const members = await get("SELECT COUNT(*) AS c FROM meeting_members WHERE meeting_id = ?", meetingId);
  const messages = await get("SELECT COUNT(*) AS c FROM messages WHERE meeting_id = ?", meetingId);
  return { memberCount: members ? members.c : 0, messageCount: messages ? messages.c : 0 };
}

async function loadMeeting(req, res) {
  const row = await get("SELECT * FROM meetings WHERE id = ?", req.params.id);
  if (!row) {
    res.status(404).json({ error: "Meeting not found" });
    return null;
  }
  return row;
}

async function setStatus(meeting, status) {
  await run("UPDATE meetings SET status = ?, updated_at = ? WHERE id = ?", status, now(), meeting.id);
  emitToMeeting(meeting.id, "meeting:status", { meetingId: meeting.id, status });
}

// ---- list + create ----

router.get("/", async (req, res) => {
  const rows = await all("SELECT * FROM meetings ORDER BY created_at DESC");
  const meetings = [];
  for (const r of rows) {
    const c = await counts(r.id);
    meetings.push(shapeMeeting(r, c.memberCount, c.messageCount));
  }
  res.json({ meetings });
});

router.post("/", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A title is required; check the mode and limit ranges." });
  const d = parsed.data;
  const limits = pickLimits(d);
  const agentIds = [...new Set(d.agentIds || [])];
  for (const agentId of agentIds) {
    if (!(await get("SELECT id FROM ai_agents WHERE id = ?", agentId))) {
      return res.status(400).json({ error: "Unknown agent in agentIds." });
    }
  }
  const id = uid();
  const t = now();
  await run(
    `INSERT INTO meetings (id, title, mode, objective, status, max_rounds, max_responses, max_duration_sec, token_budget, max_concurrent, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?, ?, ?, ?, ?)`,
    id, d.title.trim(), d.mode || "open", d.objective || null,
    limits.maxRounds, limits.maxResponses, limits.maxDurationSec, limits.tokenBudget, limits.maxConcurrent, t, t
  );
  for (const agentId of agentIds) {
    await run("INSERT INTO meeting_members (id, meeting_id, agent_id, joined_at) VALUES (?, ?, ?, ?)", uid(), id, agentId, now());
  }
  await audit("owner", req.user.sub, "meeting.create", d.title.trim());
  const c = await counts(id);
  res.status(201).json({ meeting: shapeMeeting(await get("SELECT * FROM meetings WHERE id = ?", id), c.memberCount, c.messageCount) });
});

// ---- detail ----

router.get("/:id", async (req, res) => {
  const row = await loadMeeting(req, res);
  if (!row) return;
  const memberRows = await all(
    `SELECT a.*, d.name AS department_name,
       (SELECT COUNT(*) FROM messages msg WHERE msg.meeting_id = mm.meeting_id AND msg.sender_type = 'agent' AND msg.sender_id = a.id) AS msg_count,
       (SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) FROM agent_runs ar WHERE ar.meeting_id = mm.meeting_id AND ar.agent_id = a.id) AS token_count
     FROM meeting_members mm
     JOIN ai_agents a ON a.id = mm.agent_id
     LEFT JOIN departments d ON d.id = a.department_id
     WHERE mm.meeting_id = ?
     ORDER BY mm.joined_at ASC, a.created_at ASC`,
    row.id
  );
  const members = memberRows.map((a) => ({
    id: a.id,
    displayName: a.display_name,
    avatar: a.avatar,
    jobTitle: a.job_title,
    department: a.department_id ? { id: a.department_id, name: a.department_name } : null,
    departmentName: a.department_name || null,
    providerId: a.provider_id,
    connectionId: a.connection_id,
    model: a.model,
    voiceConfig: parseVoiceConfig(a.voice_config),
    status: a.status,
    availability: a.availability,
    ready: !!(a.connection_id && a.model),
    messageCount: a.msg_count || 0,
    tokenCount: a.token_count || 0,
  }));
  const names = Object.fromEntries(memberRows.map((a) => [a.id, a.display_name]));
  const msgRows = await all("SELECT * FROM messages WHERE meeting_id = ? ORDER BY created_at ASC", row.id);
  // Resolve sender names for agents who may have left the member list.
  for (const m of msgRows) {
    if (m.sender_type === "agent" && m.sender_id && !names[m.sender_id]) {
      const a = await get("SELECT display_name FROM ai_agents WHERE id = ?", m.sender_id);
      if (a) names[m.sender_id] = a.display_name;
    }
  }
  const messages = msgRows.map((m) => shapeMessage(m, names));
  const rounds = (await all("SELECT * FROM discussion_rounds WHERE meeting_id = ? ORDER BY round_no ASC", row.id)).map((r) => ({
    id: r.id, roundNo: r.round_no, status: r.status, createdAt: r.created_at,
  }));
  const c = await counts(row.id);
  res.json({ meeting: shapeMeeting(row, c.memberCount, c.messageCount), members, messages, rounds });
});

// ---- update + delete ----

router.patch("/:id", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status === "live") return res.status(400).json({ error: "Pause or end the meeting before editing it." });
  const parsed = patchBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields; check the limit ranges." });
  const d = parsed.data;
  const limits = pickLimits({ ...d, maxRounds: d.maxRounds ?? row.max_rounds, maxResponses: d.maxResponses ?? row.max_responses, maxDurationSec: d.maxDurationSec ?? row.max_duration_sec, tokenBudget: d.tokenBudget ?? row.token_budget, maxConcurrent: d.maxConcurrent ?? row.max_concurrent });
  await run(
    "UPDATE meetings SET title = ?, objective = ?, max_rounds = ?, max_responses = ?, max_duration_sec = ?, token_budget = ?, max_concurrent = ?, updated_at = ? WHERE id = ?",
    d.title !== undefined ? d.title.trim() : row.title,
    d.objective !== undefined ? d.objective : row.objective,
    limits.maxRounds, limits.maxResponses, limits.maxDurationSec, limits.tokenBudget, limits.maxConcurrent,
    now(), row.id
  );
  const c = await counts(row.id);
  res.json({ meeting: shapeMeeting(await get("SELECT * FROM meetings WHERE id = ?", row.id), c.memberCount, c.messageCount) });
});

router.delete("/:id", async (req, res) => {
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status === "live") return res.status(400).json({ error: "End the meeting before deleting it." });
  stopEngine(row.id);
  await run("DELETE FROM messages WHERE meeting_id = ?", row.id);
  await run("DELETE FROM meeting_members WHERE meeting_id = ?", row.id);
  await run("DELETE FROM discussion_rounds WHERE meeting_id = ?", row.id);
  await run("DELETE FROM agent_runs WHERE meeting_id = ?", row.id);
  await run("DELETE FROM meetings WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "meeting.delete", row.title);
  res.json({ ok: true });
});

// ---- members ----

router.post("/:id/members", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status === "live") return res.status(400).json({ error: "Pause or end the meeting before changing members." });
  const agentId = req.body && req.body.agentId;
  if (!agentId || !(await get("SELECT id FROM ai_agents WHERE id = ?", agentId))) {
    return res.status(400).json({ error: "Unknown agent." });
  }
  if (await get("SELECT id FROM meeting_members WHERE meeting_id = ? AND agent_id = ?", row.id, agentId)) {
    return res.status(400).json({ error: "Agent is already a member of this meeting." });
  }
  await run("INSERT INTO meeting_members (id, meeting_id, agent_id, joined_at) VALUES (?, ?, ?, ?)", uid(), row.id, agentId, now());
  res.status(201).json({ ok: true });
});

router.delete("/:id/members/:agentId", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status === "live") return res.status(400).json({ error: "Pause or end the meeting before changing members." });
  await run("DELETE FROM meeting_members WHERE meeting_id = ? AND agent_id = ?", row.id, req.params.agentId);
  res.json({ ok: true });
});

// ---- lifecycle ----

router.post("/:id/start", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status === "live") return res.status(400).json({ error: "Meeting is already live." });
  if (row.status === "ended") return res.status(400).json({ error: "This meeting has ended and cannot be restarted." });
  await setStatus(row, "live");
  await audit("owner", req.user.sub, "meeting.start", row.title);
  startEngine(row.id);
  const c = await counts(row.id);
  res.json({ meeting: shapeMeeting(await get("SELECT * FROM meetings WHERE id = ?", row.id), c.memberCount, c.messageCount) });
});

router.post("/:id/pause", async (req, res) => {
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status !== "live") return res.status(400).json({ error: "Only a live meeting can be paused." });
  await setStatus(row, "paused");
  await audit("owner", req.user.sub, "meeting.pause", row.title);
  const c = await counts(row.id);
  res.json({ meeting: shapeMeeting(await get("SELECT * FROM meetings WHERE id = ?", row.id), c.memberCount, c.messageCount) });
});

router.post("/:id/resume", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status !== "paused") return res.status(400).json({ error: "Only a paused meeting can be resumed." });
  await setStatus(row, "live");
  await audit("owner", req.user.sub, "meeting.resume", row.title);
  startEngine(row.id);
  const c = await counts(row.id);
  res.json({ meeting: shapeMeeting(await get("SELECT * FROM meetings WHERE id = ?", row.id), c.memberCount, c.messageCount) });
});

router.post("/:id/end", async (req, res) => {
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status !== "ended") {
    await audit("owner", req.user.sub, "meeting.end", row.title);
    await endMeeting(row.id, "owner ended the meeting");
  }
  const c = await counts(row.id);
  res.json({ meeting: shapeMeeting(await get("SELECT * FROM meetings WHERE id = ?", row.id), c.memberCount, c.messageCount) });
});

// ---- Owner messages ----

router.post("/:id/messages", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const row = await loadMeeting(req, res);
  if (!row) return;
  if (row.status === "ended") return res.status(400).json({ error: "This meeting has ended." });
  const body = req.body && typeof req.body.body === "string" ? req.body.body.trim() : "";
  if (!body) return res.status(400).json({ error: "Message body is required." });
  if (body.length > 4000) return res.status(400).json({ error: "Message is too long (max 4000 characters)." });

  const message = await insertMessage(row.id, { senderType: "owner", senderId: req.user.sub, body });

  let replies = [];
  if (row.status === "live" && row.mode === "directed") {
    const memberRows = await all(
      `SELECT a.id, a.display_name FROM meeting_members mm JOIN ai_agents a ON a.id = mm.agent_id
       WHERE mm.meeting_id = ? ORDER BY mm.joined_at ASC, a.created_at ASC`,
      row.id
    );
    const memberIds = new Set(memberRows.map((m) => m.id));
    let targets = [];
    if (Array.isArray(req.body.respondAgentIds) && req.body.respondAgentIds.length) {
      targets = req.body.respondAgentIds.filter((id) => memberIds.has(id));
    } else {
      const lower = body.toLowerCase();
      const hits = [];
      for (const m of memberRows) {
        const idx = lower.indexOf("@" + m.display_name.toLowerCase());
        if (idx >= 0) hits.push({ id: m.id, idx });
      }
      hits.sort((a, b) => a.idx - b.idx);
      targets = hits.map((h) => h.id);
    }
    if (targets.length) replies = await runDirectedTurns(row.id, targets);
  }
  res.status(201).json({ message, replies });
});

// ---- export ----

router.get("/:id/export", async (req, res) => {
  const row = await loadMeeting(req, res);
  if (!row) return;
  const memberRows = await all(
    `SELECT a.display_name, a.job_title, d.name AS department_name
     FROM meeting_members mm JOIN ai_agents a ON a.id = mm.agent_id
     LEFT JOIN departments d ON d.id = a.department_id
     WHERE mm.meeting_id = ? ORDER BY mm.joined_at ASC, a.created_at ASC`,
    row.id
  );
  const names = {};
  const allAgents = await all("SELECT id, display_name FROM ai_agents");
  for (const a of allAgents) names[a.id] = a.display_name;
  const msgRows = await all("SELECT * FROM messages WHERE meeting_id = ? ORDER BY created_at ASC", row.id);
  const messages = msgRows.map((m) => shapeMessage(m, names));

  const lines = [
    `# ${row.title}`,
    "",
    `- Mode: ${row.mode}`,
    `- Status: ${row.status}`,
    `- Created: ${row.created_at}`,
    row.ended_at ? `- Ended: ${row.ended_at}` : null,
    `- Limits: ${row.max_rounds} rounds · ${row.max_responses} responses · ${row.max_duration_sec}s · ${row.token_budget} tokens · ${row.max_concurrent} concurrent`,
    row.objective ? `- Objective: ${row.objective}` : null,
    "",
    "## Participants",
    ...(memberRows.length
      ? memberRows.map((m) => `- ${m.display_name}${m.job_title ? ` — ${m.job_title}` : ""}${m.department_name ? ` (${m.department_name})` : ""}`)
      : ["- (none)"]),
    "",
    "## Final Report",
    "",
    row.summary || "(No report generated.)",
    "",
    "## Transcript",
    "",
    ...(messages.length
      ? messages.map((m) => `**${m.senderName}** (${m.kind}, ${m.createdAt}):\n\n${m.body}\n`)
      : ["(No messages.)"]),
  ].filter((l) => l !== null);

  const slug = row.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "meeting";
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${slug}.md"`);
  res.send(lines.join("\n"));
});

export default router;
