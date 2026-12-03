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

async function shape(r) {
  const agents = await get("SELECT COUNT(*) AS c FROM ai_agents WHERE department_id = ?", r.id);
  return { id: r.id, name: r.name, description: r.description, agentCount: agents ? agents.c : 0, createdAt: r.created_at };
}

router.get("/", async (req, res) => {
  const rows = await all("SELECT * FROM departments ORDER BY name ASC");
  res.json({ departments: await Promise.all(rows.map(shape)) });
});

router.post("/", async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A department name is required." });
  const id = uid();
  try {
    await run("INSERT INTO departments (id, name, description, created_at) VALUES (?, ?, ?, ?)", id, parsed.data.name, parsed.data.description || null, now());
  } catch {
    return res.status(409).json({ error: "A department with this name already exists." });
  }
  await audit("owner", req.user.sub, "department.create", parsed.data.name);
  res.status(201).json({ department: await shape(await get("SELECT * FROM departments WHERE id = ?", id)) });
});

router.patch("/:id", async (req, res) => {
  const parsed = body.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid fields." });
  const row = await get("SELECT * FROM departments WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Department not found" });
  const name = parsed.data.name ?? row.name;
  const description = parsed.data.description !== undefined ? parsed.data.description : row.description;
  try {
    await run("UPDATE departments SET name = ?, description = ? WHERE id = ?", name, description, row.id);
  } catch {
    return res.status(409).json({ error: "A department with this name already exists." });
  }
  await audit("owner", req.user.sub, "department.update", name);
  res.json({ department: await shape(await get("SELECT * FROM departments WHERE id = ?", row.id)) });
});

router.delete("/:id", async (req, res) => {
  const row = await get("SELECT * FROM departments WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Department not found" });
  await run("UPDATE ai_agents SET department_id = NULL WHERE department_id = ?", row.id);
  await run("DELETE FROM departments WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "department.delete", row.name);
  res.json({ ok: true });
});

export default router;
