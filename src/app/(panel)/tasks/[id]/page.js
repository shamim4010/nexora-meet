"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { io } from "socket.io-client";
import { ArrowLeft, Ban, Check, Play, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { api, API_URL, getToken } from "@/lib/api";

const STATUS_DOT = {
  pending: "bg-secondary",
  assigned: "bg-secondary",
  in_progress: "bg-primary animate-pulse",
  under_review: "bg-amber-400",
  needs_approval: "bg-amber-400",
  completed: "bg-primary",
  failed: "bg-red-400",
  cancelled: "bg-muted",
  running: "bg-primary animate-pulse",
  skipped: "bg-muted",
};

const PRIORITY_DOT = {
  critical: "bg-red-400",
  high: "bg-amber-400",
  medium: "bg-secondary",
  low: "bg-muted",
};

const label = (s) => String(s || "").replace(/_/g, " ");
const RUNNABLE = ["pending", "assigned", "failed", "in_progress"];

export default function TaskDetailPage() {
  const params = useParams();
  const id = params.id;
  const [task, setTask] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [runs, setRuns] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [agents, setAgents] = useState([]);
  const [newAssign, setNewAssign] = useState({ agentId: "", role: "executor" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const statusRef = useRef(null);
  statusRef.current = task ? task.status : null;

  const load = useCallback(async () => {
    try {
      const d = await api("/api/tasks/" + id);
      setTask(d.task);
      setAssignments(d.assignments || []);
      setRuns(d.runs || []);
      setApprovals(d.approvals || []);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api("/api/agents").then((a) => setAgents(a.agents)).catch(() => {});
  }, []);

  // Live updates over Socket.IO (room "tasks").
  useEffect(() => {
    const socket = io(API_URL, { auth: { token: getToken() }, transports: ["websocket", "polling"] });
    socket.on("connect", () => socket.emit("room:join", "tasks"));
    socket.on("task:update", (p) => { if (p && p.taskId === id) load(); });
    socket.on("task:status", (p) => { if (p && p.taskId === id) load(); });
    return () => { socket.disconnect(); };
  }, [id, load]);

  // Polling fallback while work is in flight.
  useEffect(() => {
    const t = setInterval(() => {
      if (statusRef.current === "in_progress" || statusRef.current === "under_review") load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function act(action) {
    setBusy(action);
    setError("");
    try {
      await api(`/api/tasks/${id}/${action}`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  function cancel() {
    if (!window.confirm("Cancel this task? Work in flight will stop at the next stage.")) return;
    act("cancel");
  }

  async function assign() {
    if (!newAssign.agentId) return;
    setBusy("assign");
    setError("");
    try {
      await api(`/api/tasks/${id}/assign`, { method: "POST", body: JSON.stringify(newAssign) });
      setNewAssign({ agentId: "", role: "executor" });
      await load();
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  async function unassign(agentId) {
    setBusy("unassign" + agentId);
    setError("");
    try {
      await api(`/api/tasks/${id}/assign/${agentId}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  if (!task) {
    return (
      <div>
        <Link href="/tasks" className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors duration-150 hover:text-ink">
          <ArrowLeft size={15} strokeWidth={1.5} />
          Tasks & Projects
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-panel p-10 text-center text-sm text-muted">
          {error || "Loading task…"}
        </div>
      </div>
    );
  }

  const running = task.status === "in_progress" || task.status === "under_review";
  const canRun = RUNNABLE.includes(task.status) && !running;
  const canDecide = task.status === "needs_approval" || task.status === "under_review";
  const depBlocked = task.dependsOn && task.dependsOn.status !== "completed";

  const btn = "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 disabled:opacity-50";
  const btnPrimary = `${btn} bg-primary text-black hover:bg-primarydim`;
  const btnGhost = `${btn} border border-line bg-surface hover:bg-raised`;

  const metaRow = (k, v) => (
    <div className="flex items-start justify-between gap-3 py-2">
      <span className="text-xs font-medium text-muted">{k}</span>
      <span className="text-right text-sm text-secondary">{v}</span>
    </div>
  );

  return (
    <div>
      <Link href="/tasks" className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors duration-150 hover:text-ink">
        <ArrowLeft size={15} strokeWidth={1.5} />
        Tasks & Projects
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold">{task.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[task.status] || "bg-muted"}`} />
              {label(task.status)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[task.priority] || "bg-muted"}`} />
              {task.priority} priority
            </span>
            <span className="font-mono text-xs text-muted">{task.workflow} workflow</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canDecide && (
            <>
              <button disabled={!!busy} onClick={() => act("approve")} className={btnPrimary}>
                <Check size={15} strokeWidth={1.5} />
                {busy === "approve" ? "Approving…" : task.status === "under_review" ? "Verify & approve" : "Approve"}
              </button>
              <button disabled={!!busy} onClick={() => act("reject")} className={btnGhost}>
                <X size={15} strokeWidth={1.5} />
                {busy === "reject" ? "Rejecting…" : "Reject"}
              </button>
            </>
          )}
          {canRun && (
            <button disabled={!!busy || depBlocked} onClick={() => act("run")} className={btnPrimary} title={depBlocked ? "The dependency is not completed yet" : ""}>
              <Play size={15} strokeWidth={1.5} />
              {busy === "run" ? "Starting…" : task.status === "failed" || task.status === "in_progress" ? "Run again" : "Run task"}
            </button>
          )}
          {running && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2 text-sm text-secondary">
              <RotateCcw size={15} strokeWidth={1.5} className="animate-spin" />
              Working…
            </span>
          )}
          {task.status !== "completed" && task.status !== "cancelled" && (
            <button disabled={!!busy} onClick={cancel} className={btnGhost}>
              <Ban size={15} strokeWidth={1.5} />
              Cancel
            </button>
          )}
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}
      {depBlocked && canRun && (
        <p className="mt-4 rounded-lg border border-amber-400/25 bg-amber-400/[0.05] px-4 py-3 text-sm text-amber-200">
          Waiting on dependency: {task.dependsOn.title} is {label(task.dependsOn.status)}. This task can run once it is completed.
        </p>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-base font-medium">Details</h2>
          <div className="mt-2 divide-y divide-[rgba(235,242,238,0.05)]">
            {metaRow("Department", task.department ? task.department.name : "None")}
            {metaRow("Deadline", task.deadline ? new Date(task.deadline).toLocaleString() : "None")}
            {metaRow("Owner approval", task.requiresApproval ? "Required" : "Not required")}
            {metaRow("Created", new Date(task.createdAt).toLocaleString())}
            {metaRow("Updated", new Date(task.updatedAt).toLocaleString())}
          </div>
          {task.dependsOn && (
            <div className="mt-3 rounded-lg bg-surface px-3 py-2.5 text-sm">
              <span className="text-muted">Depends on </span>
              <Link href={"/tasks/" + task.dependsOn.id} className="font-medium hover:text-primary">{task.dependsOn.title}</Link>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-secondary">
                <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[task.dependsOn.status] || "bg-muted"}`} />
                {label(task.dependsOn.status)}
              </span>
            </div>
          )}
          {task.description && (
            <div className="mt-4">
              <p className="text-xs font-medium text-muted">Description</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-secondary">{task.description}</p>
            </div>
          )}
          {task.deliverables && (
            <div className="mt-4">
              <p className="text-xs font-medium text-muted">Required deliverables</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-secondary">{task.deliverables}</p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5 lg:col-span-2">
          <h2 className="text-base font-medium">Assignments & reports</h2>
          {!running && (
            <div className="mt-3 flex gap-2">
              <select value={newAssign.agentId} onChange={(e) => setNewAssign({ ...newAssign, agentId: e.target.value })} className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm">
                <option value="">Select an agent…</option>
                {agents.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.displayName}{ag.connection && ag.model ? "" : " — no connection/model, will be skipped"}
                  </option>
                ))}
              </select>
              <select value={newAssign.role} onChange={(e) => setNewAssign({ ...newAssign, role: e.target.value })} className="w-32 shrink-0 rounded-lg border border-line bg-panel px-3 py-2 text-sm">
                {["lead", "executor", "reviewer"].map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <button disabled={!!busy || !newAssign.agentId} onClick={assign} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors duration-150 hover:bg-raised disabled:opacity-50">
                <Plus size={15} strokeWidth={1.5} />
                {busy === "assign" ? "Adding…" : "Assign"}
              </button>
            </div>
          )}
          {assignments.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No agents assigned yet — a task needs at least one lead or executor to run.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {assignments.map((a) => (
                <article key={a.id} className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm">
                      <span className="text-base">{a.agent.avatar || "🤖"}</span>
                      <span className="font-medium">{a.agent.displayName}</span>
                      {a.agent.jobTitle && <span className="text-xs text-muted">{a.agent.jobTitle}</span>}
                      {!a.agent.ready && <span className="text-xs text-muted">no connection/model</span>}
                    </span>
                    <span className="inline-flex items-center gap-2 text-xs text-secondary">
                      <span className="font-mono text-[11px] text-muted">{a.role}</span>
                      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[a.status] || "bg-muted"}`} />
                      {label(a.status)}
                      {!running && (
                        <button disabled={!!busy} onClick={() => unassign(a.agentId)} className="ml-1 rounded-md p-1 text-muted transition-colors duration-150 hover:bg-panel hover:text-red-300 disabled:opacity-50" aria-label={`Remove ${a.agent.displayName}`}>
                          <Trash2 size={13} strokeWidth={1.5} />
                        </button>
                      )}
                    </span>
                  </div>
                  {a.report ? (
                    <div className="mt-3 rounded-lg bg-panel px-3.5 py-3">
                      <p className="whitespace-pre-wrap text-sm text-secondary">{a.report}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted">No report yet.</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-base font-medium">Execution history</h2>
          {runs.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No runs yet. Every agent run for this task will be recorded here with its tokens and outcome.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {runs.map((r) => (
                <li key={r.id} className="rounded-lg bg-surface px-3.5 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <span className="font-medium">{r.agentName}</span>
                      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[r.status] || "bg-muted"}`} />
                      <span className="text-xs text-secondary">{label(r.status)}</span>
                    </span>
                    <span className="font-mono text-xs tabular-nums text-muted">
                      {(r.promptTokens + r.completionTokens).toLocaleString()} tokens
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs tabular-nums text-muted">
                    {new Date(r.startedAt).toLocaleString()}
                    {r.finishedAt ? ` → ${new Date(r.finishedAt).toLocaleString()}` : " → running"}
                  </p>
                  {r.error && <p className="mt-1 text-xs text-red-300">{r.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-base font-medium">Approvals</h2>
          {approvals.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No approval requests for this task. When a run needs your sign-off, it will appear here and in the queue on the task list.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {approvals.map((a) => (
                <li key={a.id} className="rounded-lg bg-surface px-3.5 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{a.action}</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                      <span className={`h-1.5 w-1.5 rounded-full ${a.status === "approved" ? "bg-primary" : a.status === "rejected" ? "bg-red-400" : "bg-amber-400"}`} />
                      {a.status}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs tabular-nums text-muted">
                    requested by {a.agentName || "an agent"} · {new Date(a.createdAt).toLocaleString()}
                    {a.decidedAt ? ` · decided ${new Date(a.decidedAt).toLocaleString()}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
