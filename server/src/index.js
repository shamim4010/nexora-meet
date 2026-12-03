import express from "express";
import "express-async-errors";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { initDb, getSetting } from "./db/index.js";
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

const app = express();
const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
app.use(cors({ origin: clientUrl, credentials: true }));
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

app.get("/health", async (req, res) => {
  res.json({ ok: true, app: "NexoraMeet", emergencyStop: (await getSetting("emergency_stop", "0")) === "1" });
});

app.use("/api/auth", authRateLimit, authRoutes);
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
