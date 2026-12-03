"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const EMPTY = {
  displayName: "", providerId: "", model: "", avatar: "🤖", jobTitle: "", departmentId: "",
  primaryDuty: "", secondaryDuty: "", personality: "", systemInstructions: "",
  capabilities: "", memoryEnabled: true, availability: "available",
  canMessageAgents: false, canCreateTasks: false, canUseWeb: false, requiresApproval: true, tools: "",
};

const AVATARS = ["🤖", "🧠", "🔍", "💻", "📊", "🛡️", "🎨", "🧪", "📣", "⚖️"];

export default function MembersPage() {
  const [agents, setAgents] = useState([]);
  const [providers, setProviders] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(null); // null = closed, object = open (with optional id)
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [a, p, d] = await Promise.all([api("/api/agents"), api("/api/providers"), api("/api/departments")]);
      setAgents(a.agents);
      setProviders(p.providers);
      setDepartments(d.departments);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  function openCreate() {
    setForm({ ...EMPTY });
    setError("");
  }
  function openEdit(agent) {
    setForm({
      id: agent.id,
      displayName: agent.displayName,
      providerId: agent.provider ? agent.provider.id : "",
      model: agent.model || "",
      avatar: agent.avatar || "🤖",
      jobTitle: agent.jobTitle || "",
      departmentId: agent.department ? agent.department.id : "",
      primaryDuty: agent.primaryDuty || "",
      secondaryDuty: agent.secondaryDuty || "",
      personality: agent.personality || "",
      systemInstructions: agent.systemInstructions || "",
      capabilities: (agent.capabilities || []).join(", "),
      memoryEnabled: agent.memoryEnabled,
      availability: agent.availability,
      canMessageAgents: agent.permissions.canMessageAgents,
      canCreateTasks: agent.permissions.canCreateTasks,
      canUseWeb: agent.permissions.canUseWeb,
      requiresApproval: agent.permissions.requiresApproval,
      tools: (agent.permissions.tools || []).join(", "),
    });
    setError("");
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      displayName: form.displayName,
      providerId: form.providerId || null,
      model: form.model || null,
      avatar: form.avatar || null,
      jobTitle: form.jobTitle || null,
      departmentId: form.departmentId || null,
      primaryDuty: form.primaryDuty || null,
      secondaryDuty: form.secondaryDuty || null,
      personality: form.personality || null,
      systemInstructions: form.systemInstructions || null,
      capabilities: form.capabilities.split(",").map((s) => s.trim()).filter(Boolean),
      memoryEnabled: form.memoryEnabled,
      availability: form.availability,
      permissions: {
        tools: form.tools.split(",").map((s) => s.trim()).filter(Boolean),
        canMessageAgents: form.canMessageAgents,
        canCreateTasks: form.canCreateTasks,
        canUseWeb: form.canUseWeb,
        requiresApproval: form.requiresApproval,
      },
    };
    try {
      if (form.id) await api("/api/agents/" + form.id, { method: "PATCH", body: JSON.stringify(payload) });
      else await api("/api/agents", { method: "POST", body: JSON.stringify(payload) });
      setForm(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function remove(agent) {
    if (!window.confirm(`Delete agent "${agent.displayName}"? This cannot be undone.`)) return;
    try {
      await api("/api/agents/" + agent.id, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  const field = "w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm";
  const label = "mb-1 block text-[11px] font-semibold tracking-wide text-muted";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold">AI Members</h1>
          <p className="mt-1 text-sm text-muted">Every agent has its own identity, job, duties and permission boundary.</p>
        </div>
        <button onClick={openCreate} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-black hover:brightness-110">+ Add Agent</button>
      </div>

      {error && !form && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      {agents.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center">
          <p className="text-4xl">🤖</p>
          <p className="mt-3 font-display text-lg font-bold">No agents yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Add your first AI member: pick a provider, give it a name, a department, a job title and clear duties. Provider API connections arrive in Phase 2.</p>
          <button onClick={openCreate} className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-black hover:brightness-110">Create the first agent</button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((a) => (
            <article key={a.id} className="glass rounded-2xl p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-2xl">{a.avatar || "🤖"}</div>
                  <div>
                    <h2 className="font-display text-base font-bold leading-tight">{a.displayName}</h2>
                    <p className="text-xs text-muted">{a.jobTitle || "No job title yet"}</p>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${a.status === "stopped" ? "bg-red-500/15 text-red-300" : a.availability === "offline" ? "bg-white/10 text-muted" : "bg-primary/15 text-primary"}`}>
                  {a.status === "stopped" ? "Stopped" : a.availability}
                </span>
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Provider</dt><dd>{a.provider ? a.provider.name : "—"}{a.model ? ` · ${a.model}` : ""}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Department</dt><dd>{a.department ? a.department.name : "—"}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Primary duty</dt><dd className="line-clamp-2">{a.primaryDuty || "—"}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Usage</dt><dd>{a.stats.runs} runs · {a.stats.tokens.toLocaleString()} tokens · ${Number(a.stats.cost).toFixed(2)}</dd></div>
              </dl>
              <div className="mt-4 flex gap-2">
                <button onClick={() => openEdit(a)} className="flex-1 rounded-xl border border-line py-2 text-sm font-medium hover:border-primary/50">Edit</button>
                <button onClick={() => remove(a)} className="rounded-xl border border-line px-3 py-2 text-sm text-red-300 hover:border-red-400/40">Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setForm(null)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="glass my-8 w-full max-w-2xl rounded-3xl p-6">
            <h2 className="font-display text-xl font-bold">{form.id ? "Edit Agent" : "Add AI Agent"}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>DISPLAY NAME *</label>
                <input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} className={field} placeholder="e.g. Nova" />
              </div>
              <div>
                <label className={label}>AVATAR</label>
                <div className="flex flex-wrap gap-1.5">
                  {AVATARS.map((av) => (
                    <button type="button" key={av} onClick={() => setForm({ ...form, avatar: av })} className={`grid h-9 w-9 place-items-center rounded-lg border text-lg ${form.avatar === av ? "border-primary bg-primary/15" : "border-line"}`}>{av}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className={label}>PROVIDER</label>
                <select value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value })} className={field}>
                  <option value="">Select provider…</option>
                  {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className={label}>MODEL</label>
                <input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={field} placeholder="e.g. gpt-4o, gemini-2.0-flash…" />
              </div>
              <div>
                <label className={label}>JOB TITLE</label>
                <input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className={field} placeholder="e.g. Chief Research Analyst" />
              </div>
              <div>
                <label className={label}>DEPARTMENT</label>
                <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className={field}>
                  <option value="">Select department…</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className={label}>AVAILABILITY</label>
                <select value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })} className={field}>
                  <option value="available">Available</option>
                  <option value="busy">Busy</option>
                  <option value="offline">Offline</option>
                </select>
              </div>
              <div>
                <label className={label}>CAPABILITIES (COMMA SEPARATED)</label>
                <input value={form.capabilities} onChange={(e) => setForm({ ...form, capabilities: e.target.value })} className={field} placeholder="research, writing, code review" />
              </div>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className={label}>PRIMARY DUTY</label>
                <textarea rows={2} value={form.primaryDuty} onChange={(e) => setForm({ ...form, primaryDuty: e.target.value })} className={field} placeholder="The one responsibility this agent owns" />
              </div>
              <div>
                <label className={label}>SECONDARY DUTY</label>
                <textarea rows={2} value={form.secondaryDuty} onChange={(e) => setForm({ ...form, secondaryDuty: e.target.value })} className={field} />
              </div>
              <div>
                <label className={label}>PERSONALITY</label>
                <textarea rows={2} value={form.personality} onChange={(e) => setForm({ ...form, personality: e.target.value })} className={field} placeholder="e.g. Direct, evidence-first, challenges weak arguments" />
              </div>
              <div>
                <label className={label}>SYSTEM INSTRUCTIONS</label>
                <textarea rows={3} value={form.systemInstructions} onChange={(e) => setForm({ ...form, systemInstructions: e.target.value })} className={field} placeholder="Private instructions only this agent receives" />
              </div>
            </div>
            <fieldset className="mt-5 rounded-2xl border border-line p-4">
              <legend className="px-2 text-xs font-semibold tracking-wide text-muted">PERMISSIONS</legend>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                {[
                  ["canMessageAgents", "Can message other agents"],
                  ["canCreateTasks", "Can create tasks"],
                  ["canUseWeb", "Can use web research"],
                  ["requiresApproval", "Sensitive actions need Owner approval"],
                  ["memoryEnabled", "Individual memory enabled"],
                ].map(([key, text]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input type="checkbox" checked={!!form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} className="h-4 w-4 accent-[#00E58B]" />
                    {text}
                  </label>
                ))}
              </div>
              <div className="mt-3">
                <label className={label}>ALLOWED TOOLS (COMMA SEPARATED)</label>
                <input value={form.tools} onChange={(e) => setForm({ ...form, tools: e.target.value })} className={field} placeholder="web_research, file_read, code_analysis" />
              </div>
            </fieldset>
            {error && <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button disabled={busy} className="flex-1 rounded-xl bg-primary py-3 font-semibold text-black hover:brightness-110 disabled:opacity-50">{busy ? "Saving…" : form.id ? "Save changes" : "Create agent"}</button>
              <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-line px-5 font-medium">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
