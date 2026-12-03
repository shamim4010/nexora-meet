import { Router } from "express";
import { z } from "zod";
import { all, get, run, audit, getSetting, setSetting } from "../db/index.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

// ---- Providers (list + enable/disable; connections live in Phase 2) ----
router.get("/providers", async (req, res) => {
  const rows = await all("SELECT * FROM ai_providers ORDER BY name ASC");
  const providers = await Promise.all(rows.map(async (p) => {
    const conns = await get("SELECT COUNT(*) AS c FROM ai_connections WHERE provider_id = ?", p.id);
    const agents = await get("SELECT COUNT(*) AS c FROM ai_agents WHERE provider_id = ?", p.id);
    return {
      id: p.id, slug: p.slug, name: p.name, kind: p.kind, baseUrl: p.base_url,
      enabled: !!p.enabled, connectionCount: conns ? conns.c : 0, agentCount: agents ? agents.c : 0,
    };
  }));
  res.json({ providers });
});

const providerPatchBody = z.object({ enabled: z.boolean().optional() });

router.patch("/providers/:id", async (req, res) => {
  const row = await get("SELECT * FROM ai_providers WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Provider not found" });
  const parsed = providerPatchBody.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "enabled must be a boolean." });
  const enabled = parsed.data.enabled !== undefined ? parsed.data.enabled : !!row.enabled;
  await run("UPDATE ai_providers SET enabled = ? WHERE id = ?", enabled ? 1 : 0, row.id);
  await audit("owner", req.user.sub, enabled ? "provider.enable" : "provider.disable", row.name);
  res.json({ ok: true, enabled });
});

// ---- Read-only lists for later-phase modules (tables exist from Phase 1) ----
// Meetings are owned by routes/meetings.js (Phase 4) — no stub here.
// Tasks and approvals are owned by routes/tasks.js (Phase 5) — no stubs here.
// Memories and knowledge are owned by routes/memory.js (Phase 6) — no stub here.

// ---- Dashboard stats ----
router.get("/stats", async (req, res) => {
  const c = async (sql) => {
    const r = await get(sql);
    return r ? r.c : 0;
  };
  const usage = await get("SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS tokens, COALESCE(SUM(cost), 0) AS cost FROM usage_logs");
  res.json({
    totalAgents: await c("SELECT COUNT(*) AS c FROM ai_agents"),
    activeAgents: await c("SELECT COUNT(*) AS c FROM ai_agents WHERE status IN ('working', 'in_meeting')"),
    currentMeetings: await c("SELECT COUNT(*) AS c FROM meetings WHERE status = 'live'"),
    totalMeetings: await c("SELECT COUNT(*) AS c FROM meetings"),
    pendingTasks: await c("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('pending', 'assigned', 'needs_approval')"),
    totalTasks: await c("SELECT COUNT(*) AS c FROM tasks"),
    pendingApprovals: await c("SELECT COUNT(*) AS c FROM approvals WHERE status = 'pending'"),
    totalMemories: await c("SELECT COUNT(*) AS c FROM memories"),
    departmentCount: await c("SELECT COUNT(*) AS c FROM departments"),
    totalTokens: usage ? usage.tokens : 0,
    estimatedCost: usage ? usage.cost : 0,
    emergencyStop: (await getSetting("emergency_stop", "0")) === "1",
    recentActivity: (await all("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 10")).map((a) => ({
      id: a.id, actor: a.actor, action: a.action, detail: a.detail, createdAt: a.created_at,
    })),
  });
});

// ---- Organization settings + emergency stop ----
router.get("/settings", async (req, res) => {
  res.json({
    orgName: await getSetting("org_name", "NexoraMeet Council"),
    emergencyStop: (await getSetting("emergency_stop", "0")) === "1",
  });
});

const settingsPatchBody = z.object({ orgName: z.string().trim().min(1).max(120).optional() });

router.patch("/settings", async (req, res) => {
  const parsed = settingsPatchBody.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "orgName must be a non-empty string of at most 120 characters." });
  if (parsed.data.orgName) {
    await setSetting("org_name", parsed.data.orgName);
    await audit("owner", req.user.sub, "settings.org_name", parsed.data.orgName);
  }
  res.json({ ok: true, orgName: await getSetting("org_name", "NexoraMeet Council") });
});

router.post("/settings/emergency-stop", async (req, res) => {
  await setSetting("emergency_stop", "1");
  await run("UPDATE ai_agents SET status = 'stopped' WHERE status IN ('working', 'in_meeting')");
  await run("UPDATE agent_runs SET status = 'stopped', finished_at = ? WHERE status = 'running'", new Date().toISOString());
  await audit("owner", req.user.sub, "settings.emergency_stop", "All agent activity halted by Owner");
  res.json({ ok: true, emergencyStop: true });
});

router.post("/settings/resume", async (req, res) => {
  await setSetting("emergency_stop", "0");
  await run("UPDATE ai_agents SET status = 'idle' WHERE status = 'stopped'");
  await audit("owner", req.user.sub, "settings.resume", "Emergency stop lifted by Owner");
  res.json({ ok: true, emergencyStop: false });
});

export default router;
