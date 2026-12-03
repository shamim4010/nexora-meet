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

function shape(r) {
  const perm = get("SELECT * FROM agent_permissions WHERE agent_id = ?", r.id);
  const provider = r.provider_id ? get("SELECT id, slug, name FROM ai_providers WHERE id = ?", r.provider_id) : null;
  const department = r.department_id ? get("SELECT id, name FROM departments WHERE id = ?", r.department_id) : null;
  return {
    id: r.id,
    displayName: r.display_name,
    provider,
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

function upsertPermissions(agentId, p) {
  if (!p) return;
  const existing = get("SELECT * FROM agent_permissions WHERE agent_id = ?", agentId);
  const tools = p.tools ?? (existing ? JSON.parse(existing.tools || "[]") : []);
  const vals = {
    canMessageAgents: p.canMessageAgents ?? (existing ? !!existing.can_message_agents : false),
    canCreateTasks: p.canCreateTasks ?? (existing ? !!existing.can_create_tasks : false),
    canUseWeb: p.canUseWeb ?? (existing ? !!existing.can_use_web : false),
    requiresApproval: p.requiresApproval ?? (existing ? !!existing.requires_approval : true),
  };
  if (existing) {
    run(
      "UPDATE agent_permissions SET tools = ?, can_message_agents = ?, can_create_tasks = ?, can_use_web = ?, requires_approval = ?, updated_at = ? WHERE agent_id = ?",
      JSON.stringify(tools), vals.canMessageAgents ? 1 : 0, vals.canCreateTasks ? 1 : 0, vals.canUseWeb ? 1 : 0, vals.requiresApproval ? 1 : 0, now(), agentId
    );
  } else {
    run(
      "INSERT INTO agent_permissions (id, agent_id, tools, can_message_agents, can_create_tasks, can_use_web, requires_approval, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      uid(), agentId, JSON.stringify(tools), vals.canMessageAgents ? 1 : 0, vals.canCreateTasks ? 1 : 0, vals.canUseWeb ? 1 : 0, vals.requiresApproval ? 1 : 0, now()
    );
  }
}

router.get("/", (req, res) => {
  res.json({ agents: all("SELECT * FROM ai_agents ORDER BY created_at ASC").map(shape) });
});

router.post("/", (req, res) => {
  if (getSetting("emergency_stop", "0") === "1") {
    return res.status(423).json({ error: "Emergency stop is active. Resume from Settings before creating agents." });
  }
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Display name is required; other fields are optional." });
  const d = parsed.data;
  const id = uid();
  const t = now();
  run(
    `INSERT INTO ai_agents (id, display_name, provider_id, connection_id, model, avatar, job_title, department_id, primary_duty, secondary_duty, personality, system_instructions, capabilities, memory_enabled, availability, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, d.displayName, d.providerId || null, d.connectionId || null, d.model || null, d.avatar || null,
    d.jobTitle || null, d.departmentId || null, d.primaryDuty || null, d.secondaryDuty || null,
    d.personality || null, d.systemInstructions || null, JSON.stringify(d.capabilities || []),
    d.memoryEnabled === false ? 0 : 1, d.availability || "available", d.status || "idle", t, t
  );
  upsertPermissions(id, d.permissions || {});
  audit("owner", req.user.sub, "agent.create", d.displayName);
  res.status(201).json({ agent: shape(get("SELECT * FROM ai_agents WHERE id = ?", id)) });
});

router.patch("/:id", (req, res) => {
  const row = get("SELECT * FROM ai_agents WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Agent not found" });
  const parsed = body.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields." });
  const d = parsed.data;
  const pick = (v, cur) => (v !== undefined ? v : cur);
  run(
    `UPDATE ai_agents SET display_name = ?, provider_id = ?, connection_id = ?, model = ?, avatar = ?, job_title = ?, department_id = ?, primary_duty = ?, secondary_duty = ?, personality = ?, system_instructions = ?, capabilities = ?, memory_enabled = ?, availability = ?, status = ?, updated_at = ? WHERE id = ?`,
    pick(d.displayName, row.display_name), pick(d.providerId, row.provider_id), pick(d.connectionId, row.connection_id),
    pick(d.model, row.model), pick(d.avatar, row.avatar), pick(d.jobTitle, row.job_title), pick(d.departmentId, row.department_id),
    pick(d.primaryDuty, row.primary_duty), pick(d.secondaryDuty, row.secondary_duty), pick(d.personality, row.personality),
    pick(d.systemInstructions, row.system_instructions),
    d.capabilities !== undefined ? JSON.stringify(d.capabilities) : row.capabilities,
    d.memoryEnabled !== undefined ? (d.memoryEnabled ? 1 : 0) : row.memory_enabled,
    pick(d.availability, row.availability), pick(d.status, row.status), now(), row.id
  );
  if (d.permissions) upsertPermissions(row.id, d.permissions);
  audit("owner", req.user.sub, "agent.update", pick(d.displayName, row.display_name));
  res.json({ agent: shape(get("SELECT * FROM ai_agents WHERE id = ?", row.id)) });
});

router.delete("/:id", (req, res) => {
  const row = get("SELECT * FROM ai_agents WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Agent not found" });
  run("DELETE FROM agent_permissions WHERE agent_id = ?", row.id);
  run("DELETE FROM meeting_members WHERE agent_id = ?", row.id);
  run("DELETE FROM task_assignments WHERE agent_id = ?", row.id);
  run("DELETE FROM ai_agents WHERE id = ?", row.id);
  audit("owner", req.user.sub, "agent.delete", row.display_name);
  res.json({ ok: true });
});

export default router;
