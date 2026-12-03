import { Router } from "express";
import { z } from "zod";
import { all, get, run, uid, now, audit } from "../db/index.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

const body = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
});

function shape(r) {
  const agents = get("SELECT COUNT(*) AS c FROM ai_agents WHERE department_id = ?", r.id);
  return { id: r.id, name: r.name, description: r.description, agentCount: agents ? agents.c : 0, createdAt: r.created_at };
}

router.get("/", (req, res) => {
  res.json({ departments: all("SELECT * FROM departments ORDER BY name ASC").map(shape) });
});

router.post("/", (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A department name is required." });
  const id = uid();
  try {
    run("INSERT INTO departments (id, name, description, created_at) VALUES (?, ?, ?, ?)", id, parsed.data.name, parsed.data.description || null, now());
  } catch {
    return res.status(409).json({ error: "A department with this name already exists." });
  }
  audit("owner", req.user.sub, "department.create", parsed.data.name);
  res.status(201).json({ department: shape(get("SELECT * FROM departments WHERE id = ?", id)) });
});

router.patch("/:id", (req, res) => {
  const parsed = body.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields." });
  const row = get("SELECT * FROM departments WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Department not found" });
  const name = parsed.data.name ?? row.name;
  const description = parsed.data.description !== undefined ? parsed.data.description : row.description;
  try {
    run("UPDATE departments SET name = ?, description = ? WHERE id = ?", name, description, row.id);
  } catch {
    return res.status(409).json({ error: "A department with this name already exists." });
  }
  audit("owner", req.user.sub, "department.update", name);
  res.json({ department: shape(get("SELECT * FROM departments WHERE id = ?", row.id)) });
});

router.delete("/:id", (req, res) => {
  const row = get("SELECT * FROM departments WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Department not found" });
  run("UPDATE ai_agents SET department_id = NULL WHERE department_id = ?", row.id);
  run("DELETE FROM departments WHERE id = ?", row.id);
  audit("owner", req.user.sub, "department.delete", row.name);
  res.json({ ok: true });
});

export default router;
