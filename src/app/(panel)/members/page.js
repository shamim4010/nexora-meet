"use client";

import { useEffect, useState } from "react";
import { Bot, Plus, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { isTtsSupported, loadVoices, speakNow } from "@/lib/voice";

const EMPTY = {
  displayName: "", providerId: "", connectionId: "", model: "", avatar: "🤖", jobTitle: "", departmentId: "",
  primaryDuty: "", secondaryDuty: "", personality: "", systemInstructions: "",
  capabilities: "", memoryEnabled: true, availability: "available",
  canMessageAgents: false, canCreateTasks: false, canUseWeb: false, requiresApproval: true, tools: "",
  voiceEnabled: true, voiceURI: "", voiceRate: 1, voicePitch: 1,
};

const AVATARS = ["🤖", "🧠", "🔍", "💻", "📊", "🛡️", "🎨", "🧪", "📣", "⚖️"];

export default function MembersPage() {
  const [agents, setAgents] = useState([]);
  const [providers, setProviders] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [connections, setConnections] = useState([]);
  const [form, setForm] = useState(null); // null = closed, object = open (with optional id)
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [voices, setVoices] = useState([]);
  const [ttsOk, setTtsOk] = useState(false);

  // Browser voices for the voice picker (Phase 8). Loads async in Chrome.
  useEffect(() => {
    setTtsOk(isTtsSupported());
    loadVoices().then((v) => setVoices(v || []));
  }, []);

  async function load() {
    try {
      const [a, p, d, c] = await Promise.all([api("/api/agents"), api("/api/providers"), api("/api/departments"), api("/api/connections")]);
      setAgents(a.agents);
      setProviders(p.providers);
      setDepartments(d.departments);
      setConnections(c.connections);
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
      connectionId: agent.connection ? agent.connection.id : "",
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
      voiceEnabled: agent.voiceConfig ? agent.voiceConfig.enabled !== false : true,
      voiceURI: agent.voiceConfig && agent.voiceConfig.voiceURI ? agent.voiceConfig.voiceURI : "",
      voiceRate: agent.voiceConfig ? agent.voiceConfig.rate : 1,
      voicePitch: agent.voiceConfig ? agent.voiceConfig.pitch : 1,
    });
    setError("");
  }

  function testVoice() {
    speakNow({
      text: `Hello, I am ${form.displayName || "your agent"}. This is how I will sound in meetings.`,
      voiceURI: form.voiceURI || null,
      rate: Number(form.voiceRate) || 1,
      pitch: form.voicePitch === "" ? 1 : Number(form.voicePitch),
    });
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      displayName: form.displayName,
      providerId: form.providerId || null,
      connectionId: form.connectionId || null,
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
      voiceConfig: {
        enabled: !!form.voiceEnabled,
        voiceURI: form.voiceURI || null,
        rate: Number(form.voiceRate) || 1,
        pitch: form.voicePitch === "" ? 1 : Number(form.voicePitch),
      },
    };
    try {
      const r = form.id
        ? await api("/api/agents/" + form.id, { method: "PATCH", body: JSON.stringify(payload) })
        : await api("/api/agents", { method: "POST", body: JSON.stringify(payload) });
      setForm(null);
      setNotice(r.warning || "");
      await load();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function clone(agent) {
    try {
      await api("/api/agents/" + agent.id + "/clone", { method: "POST" });
      await load();
    } catch (e) {
      setError(e.message);
    }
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

  const field = "w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-sm";
  const label = "mb-1.5 block text-xs font-medium text-muted";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">AI Members</h1>
          <p className="mt-1 text-sm text-muted">Every agent has its own identity, job, duties and permission boundary</p>
        </div>
        <button onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">
          <Plus size={16} strokeWidth={1.5} />
          Add Agent
        </button>
      </div>

      {error && !form && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}
      {notice && <p className="mb-4 rounded-lg border border-amber-400/25 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-200">{notice}</p>}

      {agents.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface text-muted">
            <Bot size={24} strokeWidth={1.5} />
          </div>
          <p className="mt-4 font-display text-lg font-semibold">No agents yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Add your first AI member: connect a provider in Integrations, then assign it here with its connection, model, department, job title and clear duties.</p>
          <button onClick={openCreate} className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">Create the first agent</button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((a) => (
            <article key={a.id} className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-surface text-2xl">{a.avatar || "🤖"}</div>
                  <div>
                    <h2 className="text-base font-medium leading-tight">{a.displayName}</h2>
                    <p className="text-xs text-muted">{a.jobTitle || "No job title yet"}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                  <span className={`h-1.5 w-1.5 rounded-full ${a.status === "stopped" ? "bg-red-400" : a.availability === "offline" ? "bg-muted" : "bg-primary"}`} />
                  {a.status === "stopped" ? "Stopped" : a.availability}
                </span>
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Provider</dt><dd>{a.provider ? a.provider.name : "—"}{a.model ? ` · ${a.model}` : ""}</dd></div>
                {a.connection && <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Connection</dt><dd>{a.connection.label} <span className={a.connection.status === "ok" ? "text-primary" : "text-muted"}>({a.connection.status})</span></dd></div>}
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Department</dt><dd>{a.department ? a.department.name : "—"}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Primary duty</dt><dd className="line-clamp-2">{a.primaryDuty || "—"}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted">Usage</dt><dd className="font-mono text-[13px] tabular-nums">{a.stats.runs} runs · {a.stats.tokens.toLocaleString()} tokens · ${Number(a.stats.cost).toFixed(2)}</dd></div>
              </dl>
              <div className="mt-4 flex gap-2">
                <button onClick={() => openEdit(a)} className="flex-1 rounded-lg border border-line py-2 text-sm font-medium transition-colors duration-150 hover:bg-surface">Edit</button>
                <button onClick={() => clone(a)} className="rounded-lg border border-line px-3 py-2 text-sm font-medium transition-colors duration-150 hover:bg-surface">Clone</button>
                <button onClick={() => remove(a)} className="rounded-lg border border-line px-3 py-2 text-sm text-red-300 transition-colors duration-150 hover:border-red-400/40 hover:bg-red-500/[0.06]">Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setForm(null)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="my-8 w-full max-w-2xl rounded-2xl border border-line bg-surface p-6">
            <h2 className="font-display text-xl font-semibold">{form.id ? "Edit Agent" : "Add AI Agent"}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Display name *</label>
                <input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} className={field} placeholder="e.g. Nova" />
              </div>
              <div>
                <label className={label}>Avatar</label>
                <div className="flex flex-wrap gap-1.5">
                  {AVATARS.map((av) => (
                    <button type="button" key={av} onClick={() => setForm({ ...form, avatar: av })} className={`grid h-9 w-9 place-items-center rounded-lg border text-lg transition-colors duration-150 ${form.avatar === av ? "border-primary/60 bg-primary/10" : "border-line hover:bg-panel"}`}>{av}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className={label}>Provider</label>
                <select value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value, connectionId: "", model: "" })} className={field}>
                  <option value="">Select provider…</option>
                  {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className={label}>Connection</label>
                <select value={form.connectionId} onChange={(e) => setForm({ ...form, connectionId: e.target.value, model: "" })} className={field} disabled={!form.providerId}>
                  <option value="">No connection (assign later)…</option>
                  {connections.filter((c) => c.providerId === form.providerId).map((c) => (
                    <option key={c.id} value={c.id}>{c.label} ({c.status})</option>
                  ))}
                </select>
                {form.providerId && connections.filter((c) => c.providerId === form.providerId).length === 0 && (
                  <p className="mt-1 text-xs text-muted">No connections for this provider yet — add one in Integrations.</p>
                )}
              </div>
              <div>
                <label className={label}>Model</label>
                <input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={field} placeholder="e.g. gpt-4o, gemini-2.0-flash…" list="agent-model-options" />
                <datalist id="agent-model-options">
                  {(connections.find((c) => c.id === form.connectionId)?.models || []).map((m) => <option key={m.id} value={m.id} />)}
                </datalist>
                {form.connectionId && (connections.find((c) => c.id === form.connectionId)?.models || []).length > 0 && (
                  <p className="mt-1 text-xs text-muted">Suggestions come from the connection's tested model list — or type any model name.</p>
                )}
              </div>
              <div>
                <label className={label}>Job title</label>
                <input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className={field} placeholder="e.g. Chief Research Analyst" />
              </div>
              <div>
                <label className={label}>Department</label>
                <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className={field}>
                  <option value="">Select department…</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className={label}>Availability</label>
                <select value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })} className={field}>
                  <option value="available">Available</option>
                  <option value="busy">Busy</option>
                  <option value="offline">Offline</option>
                </select>
              </div>
              <div>
                <label className={label}>Capabilities (comma separated)</label>
                <input value={form.capabilities} onChange={(e) => setForm({ ...form, capabilities: e.target.value })} className={field} placeholder="research, writing, code review" />
              </div>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className={label}>Primary duty</label>
                <textarea rows={2} value={form.primaryDuty} onChange={(e) => setForm({ ...form, primaryDuty: e.target.value })} className={field} placeholder="The one responsibility this agent owns" />
              </div>
              <div>
                <label className={label}>Secondary duty</label>
                <textarea rows={2} value={form.secondaryDuty} onChange={(e) => setForm({ ...form, secondaryDuty: e.target.value })} className={field} />
              </div>
              <div>
                <label className={label}>Personality</label>
                <textarea rows={2} value={form.personality} onChange={(e) => setForm({ ...form, personality: e.target.value })} className={field} placeholder="e.g. Direct, evidence-first, challenges weak arguments" />
              </div>
              <div>
                <label className={label}>System instructions</label>
                <textarea rows={3} value={form.systemInstructions} onChange={(e) => setForm({ ...form, systemInstructions: e.target.value })} className={field} placeholder="Private instructions only this agent receives" />
              </div>
            </div>
            <fieldset className="mt-5 rounded-xl border border-line p-4">
              <legend className="px-2 text-xs font-medium text-muted">Permissions</legend>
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
                <label className={label}>Allowed tools (comma separated)</label>
                <input value={form.tools} onChange={(e) => setForm({ ...form, tools: e.target.value })} className={field} placeholder="web_research, file_read, code_analysis" />
              </div>
            </fieldset>
            <fieldset className="mt-5 rounded-xl border border-line p-4">
              <legend className="px-2 text-xs font-medium text-muted">Voice</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!form.voiceEnabled} onChange={(e) => setForm({ ...form, voiceEnabled: e.target.checked })} className="h-4 w-4 accent-[#00E58B]" />
                Voice enabled (this agent can be read aloud in meetings)
              </label>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Voice</label>
                  <select value={form.voiceURI} onChange={(e) => setForm({ ...form, voiceURI: e.target.value })} className={field} disabled={!form.voiceEnabled || !ttsOk}>
                    <option value="">Default voice</option>
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>{v.name} — {v.lang}</option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-muted">Voices come from this browser or device, so the list differs per machine.</p>
                </div>
                <div>
                  <label className={label}>Rate — {Number(form.voiceRate).toFixed(1)}×</label>
                  <input type="range" min="0.5" max="2" step="0.1" value={form.voiceRate} onChange={(e) => setForm({ ...form, voiceRate: Number(e.target.value) })} className="w-full accent-[#00E58B]" disabled={!form.voiceEnabled} />
                  <label className={`${label} mt-2`}>Pitch — {Number(form.voicePitch).toFixed(1)}</label>
                  <input type="range" min="0" max="2" step="0.1" value={form.voicePitch} onChange={(e) => setForm({ ...form, voicePitch: Number(e.target.value) })} className="w-full accent-[#00E58B]" disabled={!form.voiceEnabled} />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <button type="button" onClick={testVoice} disabled={!ttsOk || !form.voiceEnabled} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium transition-colors duration-150 hover:bg-panel disabled:cursor-not-allowed disabled:opacity-50">
                  <Volume2 size={15} strokeWidth={1.5} />
                  Test voice
                </button>
                {!ttsOk && <p className="text-xs text-muted">Voice preview needs a browser with speech synthesis (Chrome recommended). Settings still save and apply on supported browsers.</p>}
              </div>
            </fieldset>
            {error && <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-2.5 text-sm text-red-200">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button disabled={busy} className="flex-1 rounded-lg bg-primary py-3 font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">{busy ? "Saving…" : form.id ? "Save changes" : "Create agent"}</button>
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-line px-5 font-medium transition-colors duration-150 hover:bg-panel">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
