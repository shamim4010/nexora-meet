import { Router } from "express";
import { z } from "zod";
import { all, get, run, uid, now, audit, getSetting } from "../db/index.js";
import { requireAuth } from "../auth.js";
import { emitToRoom } from "../realtime.js";
import { startTaskRun, decideTaskApproval, parseTaskRef, TaskRunError } from "../taskRunner.js";

// Tasks & Projects (Phase 5): CRUD + assignments + execution triggers +
// Owner decisions. The execution itself lives in ../taskRunner.js.
// Approvals are served by the second router exported from this file.
const router = Router();
router.use(requireAuth);

const PRIORITIES = ["low", "medium", "high", "critical"];
const WORKFLOWS = ["sequential", "parallel"];
const ROLES = ["lead", "executor", "reviewer"];
const RUNNING_STATES = ["in_progress", "under_review"];

const assignmentShape = z.object({
  agentId: z.string().min(1).max(64),
  role: z.enum(ROLES),
});

const createBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(8000).optional().nullable(),
  priority: z.enum(PRIORITIES).optional(),
  departmentId: z.string().max(64).optional().nullable(),
  deadline: z.string().max(120).optional().nullable(),
  deliverables: z.string().max(4000).optional().nullable(),
  requiresApproval: z.boolean().optional(),
  workflow: z.enum(WORKFLOWS).optional(),
  dependsOnTaskId: z.string().max(64).optional().nullable(),
  assignments: z.array(assignmentShape).max(50).optional(),
});

const patchBody = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(8000).optional().nullable(),
  priority: z.enum(PRIORITIES).optional(),
  departmentId: z.string().max(64).optional().nullable(),
  deadline: z.string().max(120).optional().nullable(),
  deliverables: z.string().max(4000).optional().nullable(),
  requiresApproval: z.boolean().optional(),
  workflow: z.enum(WORKFLOWS).optional(),
  dependsOnTaskId: z.string().max(64).optional().nullable(),
});

async function emergencyBlocked(res) {
  if ((await getSetting("emergency_stop", "0")) === "1") {
    res.status(423).json({ error: "Emergency stop is active. Resume from Settings first." });
    return true;
  }
  return false;
}

function shapeAssignment(a) {
  return {
    id: a.id,
    taskId: a.task_id,
    agentId: a.agent_id,
    role: a.role,
    status: a.status,
    report: a.report,
    createdAt: a.created_at,
    agent: {
      id: a.agent_id,
      displayName: a.display_name,
      avatar: a.avatar,
      jobTitle: a.job_title,
      departmentName: a.department_name || null,
      model: a.model,
      ready: !!(a.connection_id && a.model),
    },
  };
}

async function loadAssignments(taskId) {
  const rows = await all(
    `SELECT ta.*, a.display_name, a.avatar, a.job_title, a.model, a.connection_id, d.name AS department_name
     FROM task_assignments ta
     JOIN ai_agents a ON a.id = ta.agent_id
     LEFT JOIN departments d ON d.id = a.department_id
     WHERE ta.task_id = ?
     ORDER BY ta.created_at ASC`,
    taskId
  );
  return rows.map(shapeAssignment);
}

async function shapeTask(r, { withAssignments = true } = {}) {
  let dependsOn = null;
  if (r.depends_on_task_id) {
    const dep = await get("SELECT id, title, status FROM tasks WHERE id = ?", r.depends_on_task_id);
    if (dep) dependsOn = { id: dep.id, title: dep.title, status: dep.status };
  }
  let department = null;
  if (r.department_id) {
    const d = await get("SELECT id, name FROM departments WHERE id = ?", r.department_id);
    if (d) department = { id: d.id, name: d.name };
  }
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    priority: r.priority,
    status: r.status,
    departmentId: r.department_id,
    department,
    deadline: r.deadline,
    deliverables: r.deliverables,
    requiresApproval: !!r.requires_approval,
    workflow: r.workflow || "parallel",
    dependsOnTaskId: r.depends_on_task_id || null,
    dependsOn,
    assignments: withAssignments ? await loadAssignments(r.id) : undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function loadTask(req, res) {
  const row = await get("SELECT * FROM tasks WHERE id = ?", req.params.id);
  if (!row) {
    res.status(404).json({ error: "Task not found" });
    return null;
  }
  return row;
}

async function validateAssignments(res, list) {
  const seen = new Set();
  for (const a of list) {
    if (seen.has(a.agentId)) {
      res.status(400).json({ error: "An agent can only be assigned once per task." });
      return false;
    }
    seen.add(a.agentId);
    if (!(await get("SELECT id FROM ai_agents WHERE id = ?", a.agentId))) {
      res.status(400).json({ error: "Unknown agent in assignments." });
      return false;
    }
  }
  if (list.length && !list.some((a) => a.role === "lead" || a.role === "executor")) {
    res.status(400).json({ error: "A task needs at least one lead or executor — a reviewer alone cannot do the work." });
    return false;
  }
  return true;
}

// ---- list + create ----

router.get("/", async (req, res) => {
  const clauses = [];
  const params = [];
  if (req.query.status) { clauses.push("status = ?"); params.push(String(req.query.status)); }
  if (req.query.department_id) { clauses.push("department_id = ?"); params.push(String(req.query.department_id)); }
  const sql = `SELECT * FROM tasks ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""} ORDER BY created_at DESC`;
  const rows = await all(sql, ...params);
  const tasks = [];
  for (const r of rows) tasks.push(await shapeTask(r));
  res.json({ tasks });
});

router.post("/", async (req, res) => {
  if (await emergencyBlocked(res)) return;
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A title is required; check the priority, workflow and assignment roles." });
  const d = parsed.data;
  if (d.departmentId && !(await get("SELECT id FROM departments WHERE id = ?", d.departmentId))) {
    return res.status(400).json({ error: "Unknown department." });
  }
  if (d.dependsOnTaskId && !(await get("SELECT id FROM tasks WHERE id = ?", d.dependsOnTaskId))) {
    return res.status(400).json({ error: "Unknown dependency task." });
  }
  const assignments = d.assignments || [];
  if (!(await validateAssignments(res, assignments))) return;

  const id = uid();
  const t = now();
  await run(
    `INSERT INTO tasks (id, title, description, priority, status, department_id, deadline, deliverables, requires_approval, workflow, depends_on_task_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, d.title.trim(), d.description || null, d.priority || "medium",
    assignments.length ? "assigned" : "pending",
    d.departmentId || null, d.deadline || null, d.deliverables || null,
    d.requiresApproval ? 1 : 0, d.workflow || "parallel", d.dependsOnTaskId || null, t, t
  );
  for (const a of assignments) {
    await run(
      "INSERT INTO task_assignments (id, task_id, agent_id, role, status, created_at) VALUES (?, ?, ?, ?, 'assigned', ?)",
      uid(), id, a.agentId, a.role, now()
    );
  }
  await audit("owner", req.user.sub, "task.create", d.title.trim());
  emitToRoom("tasks", "task:update", { taskId: id });
  res.status(201).json({ task: await shapeTask(await get("SELECT * FROM tasks WHERE id = ?", id)) });
});

// ---- detail ----

router.get("/:id", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  const task = await shapeTask(row);
  const runRows = await all(
    `SELECT ar.*, a.display_name AS agent_name
     FROM agent_runs ar JOIN ai_agents a ON a.id = ar.agent_id
     WHERE ar.task_id = ? ORDER BY ar.started_at DESC`,
    row.id
  );
  const runs = runRows.map((r) => ({
    id: r.id,
    agentId: r.agent_id,
    agentName: r.agent_name,
    status: r.status,
    promptTokens: r.prompt_tokens,
    completionTokens: r.completion_tokens,
    cost: r.cost,
    error: r.error,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  }));
  const approvalRows = await all(
    "SELECT * FROM approvals WHERE action = 'task.complete' AND detail LIKE ? ORDER BY created_at DESC",
    `%[task:${row.id}]%`
  );
  const approvals = [];
  for (const a of approvalRows) {
    let agentName = null;
    if (a.agent_id) {
      const ag = await get("SELECT display_name FROM ai_agents WHERE id = ?", a.agent_id);
      agentName = ag ? ag.display_name : null;
    }
    approvals.push({
      id: a.id, agentId: a.agent_id, agentName, action: a.action, detail: a.detail,
      status: a.status, createdAt: a.created_at, decidedAt: a.decided_at,
    });
  }
  res.json({ task, assignments: task.assignments, runs, approvals, dependency: task.dependsOn });
});

// ---- update + delete ----

router.patch("/:id", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  if (RUNNING_STATES.includes(row.status)) {
    return res.status(400).json({ error: "This task is running — wait for it to finish before editing it." });
  }
  const parsed = patchBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields; check the priority and workflow values." });
  const d = parsed.data;
  if (d.departmentId && !(await get("SELECT id FROM departments WHERE id = ?", d.departmentId))) {
    return res.status(400).json({ error: "Unknown department." });
  }
  if (d.dependsOnTaskId) {
    if (d.dependsOnTaskId === row.id) return res.status(400).json({ error: "A task cannot depend on itself." });
    if (!(await get("SELECT id FROM tasks WHERE id = ?", d.dependsOnTaskId))) {
      return res.status(400).json({ error: "Unknown dependency task." });
    }
  }
  await run(
    `UPDATE tasks SET title = ?, description = ?, priority = ?, department_id = ?, deadline = ?, deliverables = ?,
       requires_approval = ?, workflow = ?, depends_on_task_id = ?, updated_at = ? WHERE id = ?`,
    d.title !== undefined ? d.title.trim() : row.title,
    d.description !== undefined ? d.description : row.description,
    d.priority !== undefined ? d.priority : row.priority,
    d.departmentId !== undefined ? d.departmentId : row.department_id,
    d.deadline !== undefined ? d.deadline : row.deadline,
    d.deliverables !== undefined ? d.deliverables : row.deliverables,
    d.requiresApproval !== undefined ? (d.requiresApproval ? 1 : 0) : row.requires_approval,
    d.workflow !== undefined ? d.workflow : row.workflow,
    d.dependsOnTaskId !== undefined ? d.dependsOnTaskId : row.depends_on_task_id,
    now(), row.id
  );
  emitToRoom("tasks", "task:update", { taskId: row.id });
  res.json({ task: await shapeTask(await get("SELECT * FROM tasks WHERE id = ?", row.id)) });
});

router.delete("/:id", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  if (RUNNING_STATES.includes(row.status)) {
    return res.status(400).json({ error: "This task is running — cancel it before deleting it." });
  }
  await run("DELETE FROM task_assignments WHERE task_id = ?", row.id);
  await run("DELETE FROM agent_runs WHERE task_id = ?", row.id);
  await run("DELETE FROM tasks WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "task.delete", row.title);
  emitToRoom("tasks", "task:update", { taskId: row.id });
  res.json({ ok: true });
});

// ---- assignments (reassignment support) ----

router.post("/:id/assign", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  if (RUNNING_STATES.includes(row.status)) {
    return res.status(400).json({ error: "This task is running — wait for it to finish before changing assignments." });
  }
  const parsed = assignmentShape.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "agentId and a role of lead, executor or reviewer are required." });
  const { agentId, role } = parsed.data;
  if (!(await get("SELECT id FROM ai_agents WHERE id = ?", agentId))) {
    return res.status(400).json({ error: "Unknown agent." });
  }
  const existing = await get("SELECT * FROM task_assignments WHERE task_id = ? AND agent_id = ?", row.id, agentId);
  if (existing) {
    await run("UPDATE task_assignments SET role = ?, status = 'assigned', report = NULL WHERE id = ?", role, existing.id);
  } else {
    await run(
      "INSERT INTO task_assignments (id, task_id, agent_id, role, status, created_at) VALUES (?, ?, ?, ?, 'assigned', ?)",
      uid(), row.id, agentId, role, now()
    );
  }
  if (row.status === "pending") {
    await run("UPDATE tasks SET status = 'assigned', updated_at = ? WHERE id = ?", now(), row.id);
  }
  await audit("owner", req.user.sub, "task.assign", `${row.title} — agent ${agentId} as ${role}`);
  emitToRoom("tasks", "task:update", { taskId: row.id });
  res.status(201).json({ task: await shapeTask(await get("SELECT * FROM tasks WHERE id = ?", row.id)) });
});

router.delete("/:id/assign/:agentId", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  if (RUNNING_STATES.includes(row.status)) {
    return res.status(400).json({ error: "This task is running — wait for it to finish before changing assignments." });
  }
  await run("DELETE FROM task_assignments WHERE task_id = ? AND agent_id = ?", row.id, req.params.agentId);
  const left = await get("SELECT COUNT(*) AS c FROM task_assignments WHERE task_id = ?", row.id);
  if ((!left || left.c === 0) && row.status === "assigned") {
    await run("UPDATE tasks SET status = 'pending', updated_at = ? WHERE id = ?", now(), row.id);
  }
  await audit("owner", req.user.sub, "task.unassign", `${row.title} — agent ${req.params.agentId}`);
  emitToRoom("tasks", "task:update", { taskId: row.id });
  res.json({ task: await shapeTask(await get("SELECT * FROM tasks WHERE id = ?", row.id)) });
});

// ---- execution + decisions ----

router.post("/:id/run", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  try {
    const task = await startTaskRun(row.id, req.user.sub);
    res.status(202).json({ task: await shapeTask(task) });
  } catch (e) {
    if (e instanceof TaskRunError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

router.post("/:id/cancel", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  if (row.status === "completed") return res.status(400).json({ error: "A completed task cannot be cancelled." });
  if (row.status === "cancelled") return res.status(400).json({ error: "This task is already cancelled." });
  await run("UPDATE tasks SET status = 'cancelled', updated_at = ? WHERE id = ?", now(), row.id);
  emitToRoom("tasks", "task:status", { taskId: row.id, status: "cancelled" });
  emitToRoom("tasks", "task:update", { taskId: row.id, status: "cancelled" });
  await audit("owner", req.user.sub, "task.cancel", row.title);
  res.json({ task: await shapeTask(await get("SELECT * FROM tasks WHERE id = ?", row.id)) });
});

router.post("/:id/approve", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  try {
    const note = req.body && typeof req.body.note === "string" ? req.body.note.slice(0, 500) : null;
    const task = await decideTaskApproval(row.id, "approved", req.user.sub, note);
    res.json({ task: await shapeTask(task) });
  } catch (e) {
    if (e instanceof TaskRunError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

router.post("/:id/reject", async (req, res) => {
  const row = await loadTask(req, res);
  if (!row) return;
  try {
    const note = req.body && typeof req.body.note === "string" ? req.body.note.slice(0, 500) : null;
    const task = await decideTaskApproval(row.id, "rejected", req.user.sub, note);
    res.json({ task: await shapeTask(task) });
  } catch (e) {
    if (e instanceof TaskRunError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

export default router;

// ---- Approvals queue ----

export const approvalsRouter = Router();
approvalsRouter.use(requireAuth);

function shapeApproval(a, agentName, taskTitle) {
  const ref = parseTaskRef(a.detail);
  return {
    id: a.id,
    agentId: a.agent_id,
    agentName,
    action: a.action,
    detail: a.detail,
    taskId: ref.taskId,
    taskTitle: taskTitle || ref.title || null,
    status: a.status,
    createdAt: a.created_at,
    decidedAt: a.decided_at,
  };
}

approvalsRouter.get("/", async (req, res) => {
  const rows = await all(
    "SELECT * FROM approvals ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC"
  );
  const approvals = [];
  for (const a of rows) {
    let agentName = null;
    if (a.agent_id) {
      const ag = await get("SELECT display_name FROM ai_agents WHERE id = ?", a.agent_id);
      agentName = ag ? ag.display_name : null;
    }
    const ref = parseTaskRef(a.detail);
    let taskTitle = null;
    if (ref.taskId) {
      const t = await get("SELECT title FROM tasks WHERE id = ?", ref.taskId);
      taskTitle = t ? t.title : null;
    }
    approvals.push(shapeApproval(a, agentName, taskTitle));
  }
  res.json({ approvals });
});

const decideBody = z.object({ decision: z.enum(["approved", "rejected"]), note: z.string().max(500).optional() });

approvalsRouter.post("/:id/decide", async (req, res) => {
  const row = await get("SELECT * FROM approvals WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Approval not found" });
  if (row.status !== "pending") return res.status(400).json({ error: "This approval has already been decided." });
  const parsed = decideBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "decision must be \"approved\" or \"rejected\"." });
  const { decision, note } = parsed.data;
  const ref = parseTaskRef(row.detail);
  try {
    if (row.action === "task.complete" && ref.taskId) {
      // Applies the same task transition as the task approve/reject
      // endpoints (completed, or back to in_progress).
      await decideTaskApproval(ref.taskId, decision, req.user.sub, note || null, row.id);
    } else {
      await run("UPDATE approvals SET status = ?, decided_at = ? WHERE id = ?", decision, now(), row.id);
      await audit("owner", req.user.sub, `approval.${decision}`, row.action);
    }
  } catch (e) {
    if (e instanceof TaskRunError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
  const fresh = await get("SELECT * FROM approvals WHERE id = ?", row.id);
  let agentName = null;
  if (fresh.agent_id) {
    const ag = await get("SELECT display_name FROM ai_agents WHERE id = ?", fresh.agent_id);
    agentName = ag ? ag.display_name : null;
  }
  res.json({ approval: shapeApproval(fresh, agentName, null) });
});
