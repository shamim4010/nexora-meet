import { Router } from "express";
import { z } from "zod";
import { get, run, uid, now, audit } from "../db/index.js";
import { hashPassword, checkPassword, issueToken, requireAuth, publicUser } from "../auth.js";

const router = Router();

const passField = z.string().min(8).max(200);
const creds = z.object({
  email: z.string().email().max(200),
  password: passField,
});
const setupBody = creds.extend({ name: z.string().min(1).max(120) });

async function ownerExists() {
  const row = await get("SELECT COUNT(*) AS c FROM users");
  return row && row.c > 0;
}

router.get("/state", async (req, res) => {
  res.json({ ownerExists: await ownerExists() });
});

// First-run setup: creates the single Owner. Locked forever afterwards.
router.post("/setup", async (req, res) => {
  if (await ownerExists()) return res.status(403).json({ error: "Owner already exists. Registration is closed." });
  const parsed = setupBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Name, a valid email and a password of 8+ characters are required." });
  const { name, email, password } = parsed.data;
  const user = { id: uid(), name, email: email.toLowerCase(), role: "SUPER_OWNER" };
  await run(
    "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    user.id, user.name, user.email, hashPassword(password), user.role, now(), now()
  );
  await audit("owner", user.id, "owner.setup", user.email);
  res.status(201).json({ token: issueToken(user), user });
});

router.post("/login", async (req, res) => {
  const parsed = creds.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Email and password are required." });
  const { email, password } = parsed.data;
  const row = await get("SELECT * FROM users WHERE email = ?", email.toLowerCase());
  if (!row || !checkPassword(password, row.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }
  await audit("owner", row.id, "owner.login", row.email);
  res.json({ token: issueToken(row), user: publicUser(row) });
});

router.get("/me", requireAuth, async (req, res) => {
  const row = await get("SELECT * FROM users WHERE id = ?", req.user.sub);
  if (!row) return res.status(404).json({ error: "User not found" });
  res.json({ user: publicUser(row) });
});

export default router;
