import express from "express";
import "express-async-errors";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { initDb, getSetting, pingDb } from "./db/index.js";
import { verifySocketToken } from "./auth.js";
import { seed } from "./seed.js";
import authRoutes from "./routes/auth.js";
import departmentRoutes from "./routes/departments.js";
import agentRoutes from "./routes/agents.js";
import connectionRoutes from "./routes/connections.js";
import meetingRoutes from "./routes/meetings.js";
import taskRoutes, { approvalsRouter } from "./routes/tasks.js";
import memoryRoutes, { knowledgeRouter } from "./routes/memory.js";
import platformRoutes from "./routes/platform.js";
import { setIo } from "./realtime.js";

await initDb();
await seed();

// Phase 9: process-level safety nets. Rejections are logged, never
// swallowed silently; an uncaught exception is logged and the process
// exits so the platform (Render) restarts it clean instead of running
// in an unknown state.
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
  process.exit(1);
});

const app = express();
// Behind Render's proxy the real client IP arrives in X-Forwarded-For;
// one trusted hop makes req.ip correct for the rate limiters below.
app.set("trust proxy", 1);
const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
app.use(cors({ origin: clientUrl, credentials: true }));

// Phase 9: security headers on every API response. The API serves JSON
// only (the web app is a separate origin), so a strict set is safe.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  next();
});

// Phase 9: lightweight request logger — method, path, status, duration.
// No bodies, no headers, no query strings (nothing sensitive can leak).
app.use((req, res, next) => {
  if (req.path === "/health") return next();
  const started = Date.now();
  res.on("finish", () => {
    console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms`);
  });
  next();
});

app.use(express.json({ limit: "1mb" }));

// Simple in-memory rate limit for auth endpoints (per IP, 15 min window).
const attempts = new Map();
function authRateLimit(req, res, next) {
  const key = req.ip || "unknown";
  const windowMs = 15 * 60 * 1000;
  const entry = attempts.get(key) || { count: 0, reset: Date.now() + windowMs };
  if (Date.now() > entry.reset) {
    entry.count = 0;
    entry.reset = Date.now() + windowMs;
  }
  entry.count += 1;
  attempts.set(key, entry);
  if (entry.count > 60) return res.status(429).json({ error: "Too many attempts. Try again later." });
  next();
}

// Phase 9: general per-IP rate limit for the whole API (the auth
// limiter below stays as the stricter second layer). In-memory and
// per-instance — see docs/SECURITY_AUDIT.md for the residual limits.
// Localhost is exempt so the local smoke/e2e suites (which fire hundreds
// of requests from 127.0.0.1) are never throttled.
const apiHits = new Map();
function apiRateLimit(req, res, next) {
  const ip = req.ip || "unknown";
  if (ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1") return next();
  const windowMs = 10 * 60 * 1000;
  const limit = 600;
  const nowMs = Date.now();
  let entry = apiHits.get(ip);
  if (!entry || nowMs > entry.reset) {
    entry = { count: 0, reset: nowMs + windowMs };
    apiHits.set(ip, entry);
  }
  entry.count += 1;
  if (entry.count > limit) return res.status(429).json({ error: "Too many requests. Try again later." });
  next();
}
// Periodic cleanup so the map cannot grow without bound.
setInterval(() => {
  const nowMs = Date.now();
  for (const [ip, entry] of apiHits) if (nowMs > entry.reset) apiHits.delete(ip);
}, 10 * 60 * 1000).unref();

app.get("/health", async (req, res) => {
  const dbOk = await pingDb();
  const body = {
    ok: dbOk,
    app: "NexoraMeet",
    emergencyStop: (await getSetting("emergency_stop", "0")) === "1",
    db: dbOk ? "ok" : "error",
    uptimeSec: Math.floor(process.uptime()),
  };
  res.status(dbOk ? 200 : 503).json(body);
});

app.use("/api/auth", authRateLimit, authRoutes);
app.use("/api", apiRateLimit);
app.use("/api/departments", departmentRoutes);
app.use("/api/agents", agentRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/approvals", approvalsRouter);
app.use("/api/memories", memoryRoutes);
app.use("/api/knowledge", knowledgeRouter);
app.use("/api", platformRoutes);

app.use((req, res) => res.status(404).json({ error: "Not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: clientUrl, credentials: true } });
setIo(io);

io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  const user = token ? verifySocketToken(token) : null;
  if (!user) return next(new Error("Unauthorized"));
  socket.user = user;
  next();
});

io.on("connection", async (socket) => {
  socket.emit("council:ready", { user: socket.user.email, emergencyStop: (await getSetting("emergency_stop", "0")) === "1" });
  socket.on("council:ping", () => socket.emit("council:pong", { at: new Date().toISOString() }));
  socket.on("meeting:join", (id) => { if (typeof id === "string" && id) socket.join("meeting:" + id); });
  socket.on("meeting:leave", (id) => { if (typeof id === "string" && id) socket.leave("meeting:" + id); });
  // Generic named rooms (e.g. "tasks" for the Phase 5 task engine).
  socket.on("room:join", (room) => { if (typeof room === "string" && /^[a-z0-9:_-]{1,80}$/i.test(room)) socket.join(room); });
  socket.on("room:leave", (room) => { if (typeof room === "string" && room) socket.leave(room); });
});

const port = Number(process.env.PORT || 4000);
httpServer.listen(port, () => {
  console.log(`NexoraMeet server listening on :${port}`);
});
