import { Router } from "express";
import { all, get, run, audit, getSetting, setSetting } from "../db/index.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

// ---- Providers (Phase 2 groundwork: list + enable/disable are live) ----
router.get("/providers", (req, res) => {
  const providers = all("SELECT * FROM ai_providers ORDER BY name ASC").map((p) => {
    const conns = get("SELECT COUNT(*) AS c FROM ai_connections WHERE provider_id = ?", p.id);
    const agents = get("SELECT COUNT(*) AS c FROM ai_agents WHERE provider_id = ?", p.id);
    return {
      id: p.id, slug: p.slug, name: p.name, kind: p.kind, baseUrl: p.base_url,
      enabled: !!p.enabled, connectionCount: conns ? conns.c : 0, agentCount: agents ? agents.c : 0,
    };
  });
  res.json({ providers });
});

router.patch("/providers/:id", (req, res) => {
  const row = get("SELECT * FROM ai_providers WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Provider not found" });
  const enabled = req.body && typeof req.body.enabled === "boolean" ? req.body.enabled : !!row.enabled;
  run("UPDATE ai_providers SET enabled = ? WHERE id = ?", enabled ? 1 : 0, row.id);
  audit("owner", req.user.sub, enabled ? "provider.enable" : "provider.disable", row.name);
  res.json({ ok: true, enabled });
});

// ---- Read-only lists for later-phase modules (tables exist from Phase 1) ----
router.get("/meetings", (req, res) => {
  res.json({ meetings: all("SELECT * FROM meetings ORDER BY created_at DESC") });
});
router.get("/tasks", (req, res) => {
  res.json({ tasks: all("SELECT * FROM tasks ORDER BY created_at DESC") });
});
router.get("/memories", (req, res) => {
  res.json({ memories: all("SELECT * FROM memories ORDER BY created_at DESC") });
});
router.get("/approvals", (req, res) => {
  res.json({ approvals: all("SELECT * FROM approvals ORDER BY created_at DESC") });
});

// ---- Dashboard stats ----
router.get("/stats", (req, res) => {
  const c = (sql) => {
    const r = get(sql);
    return r ? r.c : 0;
  };
  const usage = get("SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS tokens, COALESCE(SUM(cost), 0) AS cost FROM usage_logs");
  res.json({
    totalAgents: c("SELECT COUNT(*) AS c FROM ai_agents"),
    activeAgents: c("SELECT COUNT(*) AS c FROM ai_agents WHERE status IN ('working', 'in_meeting')"),
    currentMeetings: c("SELECT COUNT(*) AS c FROM meetings WHERE status = 'live'"),
    totalMeetings: c("SELECT COUNT(*) AS c FROM meetings"),
    pendingTasks: c("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('pending', 'assigned', 'needs_approval')"),
    totalTasks: c("SELECT COUNT(*) AS c FROM tasks"),
    pendingApprovals: c("SELECT COUNT(*) AS c FROM approvals WHERE status = 'pending'"),
    totalMemories: c("SELECT COUNT(*) AS c FROM memories"),
    departmentCount: c("SELECT COUNT(*) AS c FROM departments"),
    totalTokens: usage ? usage.tokens : 0,
    estimatedCost: usage ? usage.cost : 0,
    emergencyStop: getSetting("emergency_stop", "0") === "1",
    recentActivity: all("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 10").map((a) => ({
      id: a.id, actor: a.actor, action: a.action, detail: a.detail, createdAt: a.created_at,
    })),
  });
});

// ---- Organization settings + emergency stop ----
router.get("/settings", (req, res) => {
  res.json({
    orgName: getSetting("org_name", "NexoraMeet Council"),
    emergencyStop: getSetting("emergency_stop", "0") === "1",
  });
});

router.patch("/settings", (req, res) => {
  if (req.body && typeof req.body.orgName === "string" && req.body.orgName.trim()) {
    setSetting("org_name", req.body.orgName.trim().slice(0, 120));
    audit("owner", req.user.sub, "settings.org_name", req.body.orgName.trim());
  }
  res.json({ ok: true, orgName: getSetting("org_name", "NexoraMeet Council") });
});

router.post("/settings/emergency-stop", (req, res) => {
  setSetting("emergency_stop", "1");
  run("UPDATE ai_agents SET status = 'stopped' WHERE status IN ('working', 'in_meeting')");
  run("UPDATE agent_runs SET status = 'stopped', finished_at = ? WHERE status = 'running'", new Date().toISOString());
  audit("owner", req.user.sub, "settings.emergency_stop", "All agent activity halted by Owner");
  res.json({ ok: true, emergencyStop: true });
});

router.post("/settings/resume", (req, res) => {
  setSetting("emergency_stop", "0");
  run("UPDATE ai_agents SET status = 'idle' WHERE status = 'stopped'");
  audit("owner", req.user.sub, "settings.resume", "Emergency stop lifted by Owner");
  res.json({ ok: true, emergencyStop: false });
});

export default router;
