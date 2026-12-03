"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ListChecks, Plus, X } from "lucide-react";
import { api } from "@/lib/api";

const STATUSES = ["pending", "assigned", "in_progress", "under_review", "needs_approval", "completed", "failed", "cancelled"];
const PRIORITIES = ["low", "medium", "high", "critical"];
const ROLES = ["lead", "executor", "reviewer"];

const STATUS_DOT = {
  pending: "bg-secondary",
  assigned: "bg-secondary",
  in_progress: "bg-primary animate-pulse",
  under_review: "bg-amber-400",
  needs_approval: "bg-amber-400",
  completed: "bg-primary",
  failed: "bg-red-400",
  cancelled: "bg-muted",
};

const PRIORITY_DOT = {
  critical: "bg-red-400",
  high: "bg-amber-400",
  medium: "bg-secondary",
  low: "bg-muted",
};

const EMPTY = {
  title: "", description: "", priority: "medium", departmentId: "", deadline: "",
  deliverables: "", requiresApproval: false, workflow: "parallel", dependsOnTaskId: "",
  assignments: [],
};

const label = (s) => s.replace(/_/g, " ");

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [allTasks, setAllTasks] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [agents, setAgents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deciding, setDeciding] = useState("");

  const load = useCallback(async () => {
    try {
      const [t, a, ag, dp] = await Promise.all([
        api("/api/tasks" + (filter ? "?status=" + encodeURIComponent(filter) : "")),
        api("/api/approvals"),
        api("/api/agents"),
        api("/api/departments"),
      ]);
      setTasks(t.tasks);
      setApprovals(a.approvals.filter((x) => x.status === "pending"));
      setAgents(ag.agents);
      setDepartments(dp.departments);
      if (!filter) setAllTasks(t.tasks);
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function decide(approval, decision) {
    setDeciding(approval.id + decision);
    setError("");
    try {
      await api(`/api/approvals/${approval.id}/decide`, { method: "POST", body: JSON.stringify({ decision }) });
      await load();
    } catch (e) {
      setError(e.message);
    }
    setDeciding("");
  }

  function addAssignment() {
    setForm((f) => ({ ...f, assignments: [...f.assignments, { agentId: agents[0] ? agents[0].id : "", role: "executor" }] }));
  }
  function setAssignment(i, patch) {
    setForm((f) => ({ ...f, assignments: f.assignments.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  }
  function removeAssignment(i) {
    setForm((f) => ({ ...f, assignments: f.assignments.filter((_, j) => j !== i) }));
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          description: form.description || null,
          priority: form.priority,
          departmentId: form.departmentId || null,
          deadline: form.deadline || null,
          deliverables: form.deliverables || null,
          requiresApproval: form.requiresApproval,
          workflow: form.workflow,
          dependsOnTaskId: form.dependsOnTaskId || null,
          assignments: form.assignments.filter((a) => a.agentId),
        }),
      });
      setForm(null);
      window.location.href = "/tasks/" + r.task.id;
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const field = "w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-sm";
  const flabel = "mb-1.5 block text-xs font-medium text-muted";
  const counts = Object.fromEntries(STATUSES.map((s) => [s, allTasks.filter((t) => t.status === s).length]));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Tasks & Projects</h1>
          <p className="mt-1 text-sm text-muted">
            Single and multi-agent tasks with dependencies, peer review and Owner approval — work counts as done
            only when the deliverables are produced and verified
          </p>
        </div>
        <button onClick={() => { setForm({ ...EMPTY }); setError(""); }} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">
          <Plus size={16} strokeWidth={1.5} />
          New Task
        </button>
      </div>

      {error && !form && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}

      {approvals.length > 0 && (
        <section className="mb-6 rounded-2xl border border-amber-400/25 bg-amber-400/[0.04] p-5">
          <h2 className="text-base font-medium">Approvals waiting for you</h2>
          <div className="mt-3 space-y-2">
            {approvals.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-panel px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {a.taskId ? <Link href={"/tasks/" + a.taskId} className="hover:text-primary">{a.taskTitle || "Task"}</Link> : a.action}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
                    {a.action} · requested by {a.agentName || "an agent"} · {new Date(a.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button disabled={!!deciding} onClick={() => decide(a, "approved")} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">
                    <Check size={15} strokeWidth={1.5} />
                    {deciding === a.id + "approved" ? "Approving…" : "Approve"}
                  </button>
                  <button disabled={!!deciding} onClick={() => decide(a, "rejected")} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors duration-150 hover:bg-raised disabled:opacity-50">
                    <X size={15} strokeWidth={1.5} />
                    {deciding === a.id + "rejected" ? "Rejecting…" : "Reject"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        <button onClick={() => setFilter("")} className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs tabular-nums transition-colors duration-150 ${filter === "" ? "border-primary/50 bg-surface text-ink" : "border-line text-muted hover:bg-surface"}`}>
          all · {allTasks.length}
        </button>
        {STATUSES.map((s) => (
          <button key={s} onClick={() => setFilter(filter === s ? "" : s)} className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs tabular-nums transition-colors duration-150 ${filter === s ? "border-primary/50 bg-surface text-ink" : "border-line text-muted hover:bg-surface"}`}>
            {label(s)} · {counts[s]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center text-sm text-muted">Loading tasks…</div>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface text-muted">
            <ListChecks size={24} strokeWidth={1.5} />
          </div>
          <p className="mt-4 font-display text-lg font-semibold">{filter ? "No tasks with this status" : "No tasks yet"}</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Create a task, assign a lead, executors and a reviewer, then run it. Agents produce the deliverables,
            a peer reviews them, and nothing is marked complete until the work itself checks out.
          </p>
          {!filter && (
            <button onClick={() => setForm({ ...EMPTY })} className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">Create the first task</button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => (
            <article key={t.id} className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Link href={"/tasks/" + t.id} className="text-base font-medium hover:text-primary">{t.title}</Link>
                  <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                    <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[t.priority] || "bg-muted"}`} />
                    {t.priority}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[t.status] || "bg-muted"}`} />
                    {label(t.status)}
                  </span>
                  <span className="font-mono text-xs text-muted">{t.workflow}</span>
                </div>
                <Link href={"/tasks/" + t.id} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium transition-colors duration-150 hover:bg-raised">Open</Link>
              </div>
              {t.description && <p className="mt-1 line-clamp-2 text-sm text-secondary">{t.description}</p>}
              <p className="mt-2 font-mono text-xs tabular-nums text-muted">
                {t.department ? t.department.name : "No department"}
                {t.deadline ? ` · due ${new Date(t.deadline).toLocaleString()}` : ""}
                {` · created ${new Date(t.createdAt).toLocaleString()}`}
              </p>
              {t.dependsOn && (
                <p className="mt-1.5 text-xs text-muted">
                  Depends on{" "}
                  <Link href={"/tasks/" + t.dependsOn.id} className="text-secondary hover:text-primary">{t.dependsOn.title}</Link>
                  {" "}({label(t.dependsOn.status)})
                </p>
              )}
              {t.assignments && t.assignments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {t.assignments.map((a) => (
                    <span key={a.id} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs text-secondary">
                      <span className="text-sm">{a.agent.avatar || "🤖"}</span>
                      {a.agent.displayName}
                      <span className="font-mono text-[11px] text-muted">{a.role}</span>
                      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[a.status] || "bg-muted"}`} />
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setForm(null)}>
          <form onSubmit={create} onClick={(e) => e.stopPropagation()} className="my-8 w-full max-w-2xl rounded-2xl border border-line bg-surface p-6">
            <h2 className="font-display text-xl font-semibold">New Task</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className={flabel}>Title *</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder="e.g. Draft the launch announcement" />
              </div>
              <div>
                <label className={flabel}>Description</label>
                <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} placeholder="What needs to be done, and any context or links the agents need" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={flabel}>Priority</label>
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={field}>
                    {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className={flabel}>Workflow</label>
                  <select value={form.workflow} onChange={(e) => setForm({ ...form, workflow: e.target.value })} className={field}>
                    <option value="parallel">Parallel — executors work at the same time</option>
                    <option value="sequential">Sequential — each executor builds on the last</option>
                  </select>
                </div>
                <div>
                  <label className={flabel}>Department</label>
                  <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className={field}>
                    <option value="">No department</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={flabel}>Deadline</label>
                  <input type="datetime-local" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className={`${field} font-mono tabular-nums`} />
                </div>
              </div>
              <div>
                <label className={flabel}>Depends on</label>
                <select value={form.dependsOnTaskId} onChange={(e) => setForm({ ...form, dependsOnTaskId: e.target.value })} className={field}>
                  <option value="">No dependency</option>
                  {allTasks.map((t) => <option key={t.id} value={t.id}>{t.title} ({label(t.status)})</option>)}
                </select>
                <p className="mt-1 text-xs text-muted">This task cannot run until the dependency is completed.</p>
              </div>
              <div>
                <label className={flabel}>Required deliverables</label>
                <textarea rows={2} value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} className={field} placeholder="What exactly must be produced for this task to count as done?" />
              </div>
              <label className="flex items-center gap-2 text-sm text-secondary">
                <input type="checkbox" checked={form.requiresApproval} onChange={(e) => setForm({ ...form, requiresApproval: e.target.checked })} className="h-4 w-4 accent-[#00E58B]" />
                Require my approval before this task counts as completed
              </label>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className={flabel + " mb-0"}>Assignments</label>
                  <button type="button" onClick={addAssignment} disabled={!agents.length} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium transition-colors duration-150 hover:bg-panel disabled:opacity-50">
                    <Plus size={13} strokeWidth={1.5} />
                    Add assignment
                  </button>
                </div>
                {agents.length === 0 ? (
                  <p className="text-sm text-muted">No agents yet — create agents in AI Members first.</p>
                ) : form.assignments.length === 0 ? (
                  <p className="text-sm text-muted">No assignments yet — the task will start as pending and can be assigned later.</p>
                ) : (
                  <div className="space-y-2">
                    {form.assignments.map((a, i) => (
                      <div key={i} className="flex gap-2">
                        <select value={a.agentId} onChange={(e) => setAssignment(i, { agentId: e.target.value })} className={field}>
                          {agents.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              {ag.displayName}{ag.connection && ag.model ? "" : " — no connection/model, will be skipped"}
                            </option>
                          ))}
                        </select>
                        <select value={a.role} onChange={(e) => setAssignment(i, { role: e.target.value })} className="w-36 shrink-0 rounded-lg border border-line bg-panel px-3 py-2.5 text-sm">
                          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <button type="button" onClick={() => removeAssignment(i)} className="shrink-0 rounded-lg border border-line px-3 text-muted transition-colors duration-150 hover:bg-panel hover:text-ink" aria-label="Remove assignment">
                          <X size={15} strokeWidth={1.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-xs text-muted">A lead plans and splits the work, executors produce it, a reviewer checks it. At least one lead or executor is needed to run.</p>
              </div>
            </div>
            {error && <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-2.5 text-sm text-red-200">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button disabled={busy} className="flex-1 rounded-lg bg-primary py-3 font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">{busy ? "Creating…" : "Create task"}</button>
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-line px-5 font-medium transition-colors duration-150 hover:bg-panel">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
