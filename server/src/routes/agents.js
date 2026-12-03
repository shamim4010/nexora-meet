import { Router } from "express";
import { z } from "zod";
import { all, get, run, uid, now, audit, getSetting } from "../db/index.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

const AVAILABILITY = ["available", "busy", "offline"];
const STATUSES = ["idle", "working", "in_meeting", "stopped"];

const body = z.object({
  displayName: z.string().min(1).max(120),
  providerId: z.string().max(64).optional().nullable(),
  connectionId: z.string().max(64).optional().nullable(),
  model: z.string().max(120).optional().nullable(),
  avatar: z.string().max(8).optional().nullable(),
  jobTitle: z.string().max(120).optional().nullable(),
  departmentId: z.string().max(64).optional().nullable(),
  primaryDuty: z.string().max(1000).optional().nullable(),
  secondaryDuty: z.string().max(1000).optional().nullable(),
  personality: z.string().max(1000).optional().nullable(),
  systemInstructions: z.string().max(8000).optional().nullable(),
  capabilities: z.array(z.string().max(60)).max(30).optional(),
  memoryEnabled: z.boolean().optional(),
  availability: z.enum(AVAILABILITY).optional(),
  status: z.enum(STATUSES).optional(),
  permissions: z
    .object({
      tools: z.array(z.string().max(60)).max(30).optional(),
      canMessageAgents: z.boolean().optional(),
      canCreateTasks: z.boolean().optional(),
      canUseWeb: z.boolean().optional(),
      requiresApproval: z.boolean().optional(),
    })
    .optional(),
});

// Phase 8: per-agent voice configuration. The server only stores it — the
// web and mobile clients consume it with their built-in speech synthesis.
// Shape: { enabled, voiceURI (Web Speech voice URI or null), rate, pitch }.
export const DEFAULT_VOICE_CONFIG = { enabled: true, voiceURI: null, rate: 1, pitch: 1 };

const voiceConfigBody = z.object({
  enabled: z.boolean().optional(),
  voiceURI: z.string().max(1024).nullable().optional(),
  rate: z.number().min(0.5).max(2).optional(),
  pitch: z.number().min(0).max(2).optional(),
});

export function parseVoiceConfig(raw) {
  if (!raw) return { ...DEFAULT_VOICE_CONFIG };
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!v || typeof v !== "object") return { ...DEFAULT_VOICE_CONFIG };
    return {
      enabled: typeof v.enabled === "boolean" ? v.enabled : DEFAULT_VOICE_CONFIG.enabled,
      voiceURI: typeof v.voiceURI === "string" ? v.voiceURI : null,
      rate: typeof v.rate === "number" && v.rate >= 0.5 && v.rate <= 2 ? v.rate : DEFAULT_VOICE_CONFIG.rate,
      pitch: typeof v.pitch === "number" && v.pitch >= 0 && v.pitch <= 2 ? v.pitch : DEFAULT_VOICE_CONFIG.pitch,
    };
  } catch {
    return { ...DEFAULT_VOICE_CONFIG };
  }
}

// Validates a voiceConfig payload (kept out of the main body schema so the
// error can be specific). Returns { value } merged over `base`, or { error }.
function readVoiceConfig(input, base) {
  if (input === undefined) return { value: null };
  const parsed = voiceConfigBody.safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid voice configuration: enabled must be a boolean, voiceURI a string or null, rate 0.5-2, pitch 0-2." };
  }
  return { value: { ...(base || DEFAULT_VOICE_CONFIG), ...parsed.data } };
}

async function shape(r) {
  const perm = await get("SELECT * FROM agent_permissions WHERE agent_id = ?", r.id);
  const provider = r.provider_id ? await get("SELECT id, slug, name FROM ai_providers WHERE id = ?", r.provider_id) : null;
  const connection = r.connection_id ? await get("SELECT id, label, status FROM ai_connections WHERE id = ?", r.connection_id) : null;
  const department = r.department_id ? await get("SELECT id, name FROM departments WHERE id = ?", r.department_id) : null;
  return {
    id: r.id,
    displayName: r.display_name,
    provider,
    connection: connection ? { id: connection.id, label: connection.label, status: connection.status } : null,
    connectionId: r.connection_id,
    model: r.model,
    avatar: r.avatar,
    jobTitle: r.job_title,
    department,
    primaryDuty: r.primary_duty,
    secondaryDuty: r.secondary_duty,
    personality: r.personality,
    systemInstructions: r.system_instructions,
    capabilities: JSON.parse(r.capabilities || "[]"),
    voiceConfig: parseVoiceConfig(r.voice_config),
    memoryEnabled: !!r.memory_enabled,
    availability: r.availability,
    status: r.status,
    stats: { runs: r.total_runs, tokens: r.total_tokens, cost: r.total_cost },
    permissions: perm
      ? {
          tools: JSON.parse(perm.tools || "[]"),
          canMessageAgents: !!perm.can_message_agents,
          canCreateTasks: !!perm.can_create_tasks,
          canUseWeb: !!perm.can_use_web,
          requiresApproval: !!perm.requires_approval,
        }
      : { tools: [], canMessageAgents: false, canCreateTasks: false, canUseWeb: false, requiresApproval: true },
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function upsertPermissions(agentId, p) {
  if (!p) return;
  const existing = await get("SELECT * FROM agent_permissions WHERE agent_id = ?", agentId);
  const tools = p.tools ?? (existing ? JSON.parse(existing.tools || "[]") : []);
  const vals = {
    canMessageAgents: p.canMessageAgents ?? (existing ? !!existing.can_message_agents : false),
    canCreateTasks: p.canCreateTasks ?? (existing ? !!existing.can_create_tasks : false),
    canUseWeb: p.canUseWeb ?? (existing ? !!existing.can_use_web : false),
    requiresApproval: p.requiresApproval ?? (existing ? !!existing.requires_approval : true),
  };
  if (existing) {
    await run(
      "UPDATE agent_permissions SET tools = ?, can_message_agents = ?, can_create_tasks = ?, can_use_web = ?, requires_approval = ?, updated_at = ? WHERE agent_id = ?",
      JSON.stringify(tools), vals.canMessageAgents ? 1 : 0, vals.canCreateTasks ? 1 : 0, vals.canUseWeb ? 1 : 0, vals.requiresApproval ? 1 : 0, now(), agentId
    );
  } else {
    await run(
      "INSERT INTO agent_permissions (id, agent_id, tools, can_message_agents, can_create_tasks, can_use_web, requires_approval, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      uid(), agentId, JSON.stringify(tools), vals.canMessageAgents ? 1 : 0, vals.canCreateTasks ? 1 : 0, vals.canUseWeb ? 1 : 0, vals.requiresApproval ? 1 : 0, now()
    );
  }
}

// Phase 3: referential checks the schema alone cannot express (SQLite
// foreign keys are not enforced at runtime). Returns an error string, or
// null after normalizing d.providerId from the connection when omitted.
async function validateLinks(d) {
  if (d.providerId && !await get("SELECT id FROM ai_providers WHERE id = ?", d.providerId)) return "Unknown provider.";
  if (d.departmentId && !await get("SELECT id FROM departments WHERE id = ?", d.departmentId)) return "Unknown department.";
  if (d.connectionId) {
    const conn = await get("SELECT id, provider_id FROM ai_connections WHERE id = ?", d.connectionId);
    if (!conn) return "Unknown connection.";
    if (d.providerId && conn.provider_id !== d.providerId) return "That connection belongs to a different provider.";
    if (!d.providerId) d.providerId = conn.provider_id;
  }
  return null;
}

// Spec: each agent must have a unique responsibility configuration. The
// Owner keeps final authority, so a clash is a warning, never a block.
async function dutyClash({ departmentId, primaryDuty, excludeId }) {
  if (!primaryDuty || !primaryDuty.trim()) return null;
  const rows = await all("SELECT id, display_name, department_id FROM ai_agents WHERE LOWER(TRIM(primary_duty)) = LOWER(TRIM(?))", primaryDuty);
  const other = rows.find((r) => r.id !== excludeId && (r.department_id || null) === (departmentId || null));
  return other ? other.display_name : null;
}

router.get("/", async (req, res) => {
  res.json({ agents: await Promise.all((await all("SELECT * FROM ai_agents ORDER BY created_at ASC")).map(shape)) });
});

router.post("/", async (req, res) => {
  if (await getSetting("emergency_stop", "0") === "1") {
    return res.status(423).json({ error: "Emergency stop is active. Resume from Settings before creating agents." });
  }
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Display name is required; other fields are optional." });
  const d = parsed.data;
  const vc = readVoiceConfig(req.body ? req.body.voiceConfig : undefined, DEFAULT_VOICE_CONFIG);
  if (vc.error) return res.status(400).json({ error: vc.error });
  const linkError = await validateLinks(d);
  if (linkError) return res.status(400).json({ error: linkError });
  const id = uid();
  const t = now();
  await run(
    `INSERT INTO ai_agents (id, display_name, provider_id, connection_id, model, avatar, job_title, department_id, primary_duty, secondary_duty, personality, system_instructions, capabilities, voice_config, memory_enabled, availability, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, d.displayName, d.providerId || null, d.connectionId || null, d.model || null, d.avatar || null,
    d.jobTitle || null, d.departmentId || null, d.primaryDuty || null, d.secondaryDuty || null,
    d.personality || null, d.systemInstructions || null, JSON.stringify(d.capabilities || []),
    JSON.stringify(vc.value || DEFAULT_VOICE_CONFIG),
    d.memoryEnabled === false ? 0 : 1, d.availability || "available", d.status || "idle", t, t
  );
  await upsertPermissions(id, d.permissions || {});
  await audit("owner", req.user.sub, "agent.create", d.displayName);
  const clash = await dutyClash({ departmentId: d.departmentId || null, primaryDuty: d.primaryDuty, excludeId: id });
  res.status(201).json({
    agent: await shape(await get("SELECT * FROM ai_agents WHERE id = ?", id)),
    ...(clash ? { warning: `"${clash}" already owns this primary duty in the same department. Responsibilities should be unique.` } : {}),
  });
});

router.post("/:id/clone", async (req, res) => {
  if (await getSetting("emergency_stop", "0") === "1") {
    return res.status(423).json({ error: "Emergency stop is active. Resume from Settings before creating agents." });
  }
  const row = await get("SELECT * FROM ai_agents WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Agent not found" });
  const id = uid();
  const t = now();
  await run(
    `INSERT INTO ai_agents (id, display_name, provider_id, connection_id, model, avatar, job_title, department_id, primary_duty, secondary_duty, personality, system_instructions, capabilities, voice_config, memory_enabled, availability, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'idle', ?, ?)`,
    id, `${row.display_name} (Copy)`, row.provider_id, row.connection_id, row.model, row.avatar,
    row.job_title, row.department_id, row.primary_duty, row.secondary_duty, row.personality,
    row.system_instructions, row.capabilities, row.voice_config, row.memory_enabled, row.availability, t, t
  );
  const perm = await get("SELECT * FROM agent_permissions WHERE agent_id = ?", row.id);
  if (perm) {
    await run(
      "INSERT INTO agent_permissions (id, agent_id, tools, can_message_agents, can_create_tasks, can_use_web, requires_approval, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      uid(), id, perm.tools, perm.can_message_agents, perm.can_create_tasks, perm.can_use_web, perm.requires_approval, t
    );
  }
  await audit("owner", req.user.sub, "agent.clone", `${row.display_name} -> ${row.display_name} (Copy)`);
  res.status(201).json({ agent: await shape(await get("SELECT * FROM ai_agents WHERE id = ?", id)) });
});

router.patch("/:id", async (req, res) => {
  const row = await get("SELECT * FROM ai_agents WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Agent not found" });
  const parsed = body.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields." });
  const d = parsed.data;
  const vc = readVoiceConfig(req.body ? req.body.voiceConfig : undefined, parseVoiceConfig(row.voice_config));
  if (vc.error) return res.status(400).json({ error: vc.error });
  const pick = (v, cur) => (v !== undefined ? v : cur);
  const links = {
    providerId: pick(d.providerId, row.provider_id),
    connectionId: pick(d.connectionId, row.connection_id),
    departmentId: pick(d.departmentId, row.department_id),
  };
  const linkError = await validateLinks(links);
  if (linkError) return res.status(400).json({ error: linkError });
  d.providerId = links.providerId; // provider may be derived from the connection
  await run(
    `UPDATE ai_agents SET display_name = ?, provider_id = ?, connection_id = ?, model = ?, avatar = ?, job_title = ?, department_id = ?, primary_duty = ?, secondary_duty = ?, personality = ?, system_instructions = ?, capabilities = ?, voice_config = ?, memory_enabled = ?, availability = ?, status = ?, updated_at = ? WHERE id = ?`,
    pick(d.displayName, row.display_name), pick(d.providerId, row.provider_id), pick(d.connectionId, row.connection_id),
    pick(d.model, row.model), pick(d.avatar, row.avatar), pick(d.jobTitle, row.job_title), pick(d.departmentId, row.department_id),
    pick(d.primaryDuty, row.primary_duty), pick(d.secondaryDuty, row.secondary_duty), pick(d.personality, row.personality),
    pick(d.systemInstructions, row.system_instructions),
    d.capabilities !== undefined ? JSON.stringify(d.capabilities) : row.capabilities,
    vc.value ? JSON.stringify(vc.value) : row.voice_config,
    d.memoryEnabled !== undefined ? (d.memoryEnabled ? 1 : 0) : row.memory_enabled,
    pick(d.availability, row.availability), pick(d.status, row.status), now(), row.id
  );
  if (d.permissions) await upsertPermissions(row.id, d.permissions);
  await audit("owner", req.user.sub, "agent.update", pick(d.displayName, row.display_name));
  const clash = await dutyClash({
    departmentId: pick(d.departmentId, row.department_id),
    primaryDuty: pick(d.primaryDuty, row.primary_duty),
    excludeId: row.id,
  });
  res.json({
    agent: await shape(await get("SELECT * FROM ai_agents WHERE id = ?", row.id)),
    ...(clash ? { warning: `"${clash}" already owns this primary duty in the same department. Responsibilities should be unique.` } : {}),
  });
});

router.delete("/:id", async (req, res) => {
  const row = await get("SELECT * FROM ai_agents WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Agent not found" });
  await run("DELETE FROM agent_permissions WHERE agent_id = ?", row.id);
  await run("DELETE FROM meeting_members WHERE agent_id = ?", row.id);
  await run("DELETE FROM task_assignments WHERE agent_id = ?", row.id);
  await run("DELETE FROM ai_agents WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "agent.delete", row.display_name);
  res.json({ ok: true });
});

export default router;
