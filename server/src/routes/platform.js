import { Router } from "express";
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

router.patch("/providers/:id", async (req, res) => {
  const row = await get("SELECT * FROM ai_providers WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Provider not found" });
  const enabled = req.body && typeof req.body.enabled === "boolean" ? req.body.enabled : !!row.enabled;
  await run("UPDATE ai_providers SET enabled = ? WHERE id = ?", enabled ? 1 : 0, row.id);
  await audit("owner", req.user.sub, enabled ? "provider.enable" : "provider.disable", row.name);
  res.json({ ok: true, enabled });
});

// ---- Read-only lists for later-phase modules (tables exist from Phase 1) ----
router.get("/meetings", async (req, res) => {
  res.json({ meetings: await all("SELECT * FROM meetings ORDER BY created_at DESC") });
});
router.get("/tasks", async (req, res) => {
  res.json({ tasks: await all("SELECT * FROM tasks ORDER BY created_at DESC") });
});
router.get("/memories", async (req, res) => {
  res.json({ memories: await all("SELECT * FROM memories ORDER BY created_at DESC") });
});
router.get("/approvals", async (req, res) => {
  res.json({ approvals: await all("SELECT * FROM approvals ORDER BY created_at DESC") });
});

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

router.patch("/settings", async (req, res) => {
  if (req.body && typeof req.body.orgName === "string" && req.body.orgName.trim()) {
    await setSetting("org_name", req.body.orgName.trim().slice(0, 120));
    await audit("owner", req.user.sub, "settings.org_name", req.body.orgName.trim());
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
