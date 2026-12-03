import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const SECRET = process.env.JWT_SECRET || "";
if (process.env.NODE_ENV === "production" && SECRET.length < 32) {
  console.error("FATAL: JWT_SECRET must be set to at least 32 characters in production.");
  process.exit(1);
}
const secret = SECRET || "dev-only-secret-change-me-nexora-meet";

export const hashPassword = (pw) => bcrypt.hashSync(pw, 12);
export const checkPassword = (pw, hash) => bcrypt.compareSync(pw, hash);

export function issueToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    secret,
    { algorithm: "HS256", expiresIn: "7d" }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    req.user = jwt.verify(token, secret, { algorithms: ["HS256"] });
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function verifySocketToken(token) {
  try {
    return jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch {
    return null;
  }
}

// Single-owner system: every authenticated user is the Owner.
export function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.created_at };
}
