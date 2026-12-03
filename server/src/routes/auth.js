import { Router } from "express";
import { z } from "zod";
import { get, run, uid, now, audit } from "../db/index.js";
import { hashPassword, checkPassword, issueToken, requireAuth, publicUser } from "../auth.js";

const router = Router();

const creds = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
});
const setupBody = creds.extend({ name: z.string().min(1).max(120) });

function ownerExists() {
  const row = get("SELECT COUNT(*) AS c FROM users");
  return row && row.c > 0;
}

router.get("/state", (req, res) => {
  res.json({ ownerExists: ownerExists() });
});

// First-run setup: creates the single Owner. Locked forever afterwards.
router.post("/setup", (req, res) => {
  if (ownerExists()) return res.status(403).json({ error: "Owner already exists. Registration is closed." });
  const parsed = setupBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Name, a valid email and a password of 8+ characters are required." });
  const { name, email, password } = parsed.data;
  const user = { id: uid(), name, email: email.toLowerCase(), role: "SUPER_OWNER" };
  run(
    "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    user.id, user.name, user.email, hashPassword(password), user.role, now(), now()
  );
  audit("owner", user.id, "owner.setup", user.email);
  res.status(201).json({ token: issueToken(user), user });
});

router.post("/login", (req, res) => {
  const parsed = creds.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Email and password are required." });
  const { email, password } = parsed.data;
  const row = get("SELECT * FROM users WHERE email = ?", email.toLowerCase());
  if (!row || !checkPassword(password, row.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }
  audit("owner", row.id, "owner.login", row.email);
  res.json({ token: issueToken(row), user: publicUser(row) });
});

router.get("/me", requireAuth, (req, res) => {
  const row = get("SELECT * FROM users WHERE id = ?", req.user.sub);
  if (!row) return res.status(404).json({ error: "User not found" });
  res.json({ user: publicUser(row) });
});

export default router;
