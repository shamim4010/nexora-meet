"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Bot, Eye, Landmark, Network, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { api } from "@/lib/api";

const SCOPES = [
  { key: "agent", Icon: Bot, title: "Individual Agent Memory", text: "Private knowledge that belongs to one agent only. Other agents can never read it." },
  { key: "shared", Icon: Network, title: "Shared Council Memory", text: "Knowledge every authorized agent can use: facts, decisions and references for the whole organization." },
  { key: "meeting", Icon: Landmark, title: "Meeting Memory", text: "Discussions, decisions, summaries and related tasks from council meetings." },
];

const SCOPE_LABEL = { agent: "Agent", shared: "Shared", meeting: "Meeting", knowledge: "Knowledge" };
const SCOPE_DOT = { agent: "bg-secondary", shared: "bg-primary", meeting: "bg-amber-400", knowledge: "bg-secondary" };

const EMPTY_FORM = { id: null, title: "", content: "", scope: "shared", agentId: "", meetingId: "" };

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function MemoryPage() {
  const [memories, setMemories] = useState([]);
  const [allMemories, setAllMemories] = useState([]);
  const [files, setFiles] = useState([]);
  const [agents, setAgents] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(null);
  const [knowledgeForm, setKnowledgeForm] = useState({ name: "", content: "" });
  const [viewFile, setViewFile] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filter && filter !== "knowledge") params.set("scope", filter);
      if (q.trim()) params.set("q", q.trim());
      const qs = params.toString();
      const [m, all, k, ag, mt] = await Promise.all([
        api("/api/memories" + (qs ? "?" + qs : "")),
        api("/api/memories"),
        api("/api/knowledge"),
        api("/api/agents"),
        api("/api/meetings"),
      ]);
      setMemories(m.memories);
      setAllMemories(all.memories);
      setFiles(k.files);
      setAgents(ag.agents);
      setMeetings(mt.meetings);
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, [filter, q]);

  useEffect(() => { load(); }, [load]);

  const counts = {
    all: allMemories.length,
    agent: allMemories.filter((m) => m.scope === "agent").length,
    shared: allMemories.filter((m) => m.scope === "shared").length,
    meeting: allMemories.filter((m) => m.scope === "meeting").length,
    knowledge: files.length,
  };

  async function saveMemory(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (form.id) {
        await api(`/api/memories/${form.id}`, {
          method: "PATCH",
          body: JSON.stringify({ title: form.title, content: form.content }),
        });
      } else {
        await api("/api/memories", {
          method: "POST",
          body: JSON.stringify({
            title: form.title,
            content: form.content,
            scope: form.scope,
            agentId: form.scope === "agent" ? form.agentId || null : null,
            meetingId: form.scope === "meeting" ? form.meetingId || null : null,
          }),
        });
      }
      setForm(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function deleteMemory(m) {
    if (!window.confirm(`Delete the memory "${m.title}"? This cannot be undone.`)) return;
    setError("");
    try {
      await api(`/api/memories/${m.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function onPickFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      setKnowledgeForm({ name: file.name, content: text });
    } catch {
      setError("That file could not be read as text.");
    }
    e.target.value = "";
  }

  async function uploadKnowledge(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/knowledge", {
        method: "POST",
        body: JSON.stringify({ name: knowledgeForm.name, content: knowledgeForm.content, mime: "text/plain" }),
      });
      setKnowledgeForm({ name: "", content: "" });
      await load();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function viewKnowledge(f) {
    setError("");
    try {
      const r = await api(`/api/knowledge/${f.id}`);
      setViewFile(r.file);
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteKnowledge(f) {
    if (!window.confirm(`Delete the document "${f.name}"? This cannot be undone.`)) return;
    setError("");
    try {
      await api(`/api/knowledge/${f.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const field = "w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-sm";
  const flabel = "mb-1.5 block text-xs font-medium text-muted";
  const chip = (key, labelText, count) => (
    <button
      key={key || "all"}
      onClick={() => setFilter(key)}
      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs tabular-nums transition-colors duration-150 ${filter === key ? "border-primary/50 bg-surface text-ink" : "border-line text-muted hover:bg-surface"}`}
    >
      {labelText} · {count}
    </button>
  );

  const knowledgeSection = (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex items-center gap-2.5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-secondary">
          <BookOpen size={18} strokeWidth={1.5} />
        </div>
        <div>
          <h2 className="text-base font-medium">Knowledge documents</h2>
          <p className="text-xs text-muted">Uploaded text joins agent context when it is relevant to the work at hand</p>
        </div>
      </div>

      <form onSubmit={uploadKnowledge} className="mt-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <input
            value={knowledgeForm.name}
            onChange={(e) => setKnowledgeForm({ ...knowledgeForm, name: e.target.value })}
            className="min-w-48 flex-1 rounded-lg border border-line bg-panel px-3 py-2.5 text-sm"
            placeholder="Document name"
          />
          <button
            type="button"
            onClick={() => fileInput.current && fileInput.current.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors duration-150 hover:bg-raised"
          >
            <Upload size={15} strokeWidth={1.5} />
            Read a text file
          </button>
          <input ref={fileInput} type="file" accept=".txt,.md,.json,.csv,.log,text/*" className="hidden" onChange={onPickFile} />
        </div>
        <textarea
          rows={4}
          value={knowledgeForm.content}
          onChange={(e) => setKnowledgeForm({ ...knowledgeForm, content: e.target.value })}
          className={field}
          placeholder="Paste the document text here, or read it from a file above (up to 200 KB)"
        />
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs tabular-nums text-muted">
            {knowledgeForm.content ? `${formatSize(new Blob([knowledgeForm.content]).size)} of text` : "No content yet"}
          </span>
          <button
            disabled={busy || !knowledgeForm.name.trim() || !knowledgeForm.content.trim()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50"
          >
            {busy ? "Adding…" : "Add document"}
          </button>
        </div>
      </form>

      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          {files.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
                  {formatSize(f.size)} · {f.mime || "text/plain"} · added {new Date(f.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => viewKnowledge(f)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:bg-raised">
                  <Eye size={13} strokeWidth={1.5} />
                  View
                </button>
                <button onClick={() => deleteKnowledge(f)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-red-300 transition-colors duration-150 hover:bg-raised">
                  <Trash2 size={13} strokeWidth={1.5} />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Memory & Knowledge</h1>
          <p className="mt-1 text-sm text-muted">
            Three separated memory scopes with Owner-controlled access, plus the documents your agents can draw on
          </p>
        </div>
        <button onClick={() => { setForm({ ...EMPTY_FORM }); setError(""); }} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">
          <Plus size={16} strokeWidth={1.5} />
          New memory
        </button>
      </div>

      {error && !form && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="grid gap-4 md:grid-cols-3">
        {SCOPES.map(({ key, Icon, title, text }) => (
          <article key={key} className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-secondary">
                <Icon size={20} strokeWidth={1.5} />
              </div>
              <span className="font-mono text-xs tabular-nums text-muted">{counts[key]} items</span>
            </div>
            <h2 className="mt-4 text-base font-medium">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-secondary">{text}</p>
          </article>
        ))}
      </div>

      <div className="mt-6 mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search size={15} strokeWidth={1.5} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-line bg-panel py-2 pl-9 pr-3 text-sm"
            placeholder="Search by relevance"
          />
        </div>
        {chip("", "all", counts.all)}
        {chip("agent", "agent", counts.agent)}
        {chip("shared", "shared", counts.shared)}
        {chip("meeting", "meeting", counts.meeting)}
        {chip("knowledge", "knowledge", counts.knowledge)}
      </div>

      {filter === "knowledge" ? (
        knowledgeSection
      ) : loading ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center text-sm text-muted">Loading memory…</div>
      ) : memories.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface text-muted">
            <BookOpen size={24} strokeWidth={1.5} />
          </div>
          <p className="mt-4 font-display text-lg font-semibold">{q || filter ? "Nothing matches" : "No memories yet"}</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Add what the council should remember. Meeting reports and finished task results are also filed here
            automatically, and agents only ever see the scopes they are allowed to.
          </p>
          {!q && !filter && (
            <button onClick={() => setForm({ ...EMPTY_FORM })} className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">Add the first memory</button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {memories.map((m) => (
            <article key={m.id} className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-medium">{m.title}</h3>
                    <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                      <span className={`h-1.5 w-1.5 rounded-full ${SCOPE_DOT[m.scope] || "bg-muted"}`} />
                      {SCOPE_LABEL[m.scope] || m.scope}
                      {m.scope === "agent" && m.agentName ? ` · ${m.agentName}` : ""}
                      {m.scope === "meeting" && m.meetingTitle ? ` · ${m.meetingTitle}` : ""}
                    </span>
                    {typeof m.score === "number" && (
                      <span className="font-mono text-xs tabular-nums text-muted">score {m.score}</span>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-secondary">{m.content}</p>
                  <p className="mt-2 font-mono text-xs tabular-nums text-muted">
                    updated {new Date(m.updatedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => { setForm({ id: m.id, title: m.title, content: m.content, scope: m.scope, agentId: m.agentId || "", meetingId: m.meetingId || "" }); setError(""); }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:bg-raised"
                  >
                    <Pencil size={13} strokeWidth={1.5} />
                    Edit
                  </button>
                  <button
                    onClick={() => deleteMemory(m)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-red-300 transition-colors duration-150 hover:bg-raised"
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {filter === "" && <div className="mt-6">{knowledgeSection}</div>}

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setForm(null)}>
          <form onSubmit={saveMemory} onClick={(e) => e.stopPropagation()} className="my-8 w-full max-w-2xl rounded-2xl border border-line bg-surface p-6">
            <h2 className="font-display text-xl font-semibold">{form.id ? "Edit memory" : "New memory"}</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className={flabel}>Title *</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder="e.g. How the council prices new work" />
              </div>
              <div>
                <label className={flabel}>Content *</label>
                <textarea required rows={6} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className={field} placeholder="The fact, decision or reference to remember" />
              </div>
              <div>
                <label className={flabel}>Scope</label>
                <select value={form.scope} disabled={!!form.id} onChange={(e) => setForm({ ...form, scope: e.target.value })} className={`${field} disabled:opacity-60`}>
                  <option value="shared">Shared — every authorized agent can use it</option>
                  <option value="agent">Agent — private to one agent</option>
                  <option value="meeting">Meeting — belongs to one meeting</option>
                </select>
                {form.id && <p className="mt-1 text-xs text-muted">Scope and links cannot be changed after creation.</p>}
              </div>
              {!form.id && form.scope === "agent" && (
                <div>
                  <label className={flabel}>Agent *</label>
                  <select required value={form.agentId} onChange={(e) => setForm({ ...form, agentId: e.target.value })} className={field}>
                    <option value="">Choose the agent this memory belongs to</option>
                    {agents.map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                  </select>
                </div>
              )}
              {!form.id && form.scope === "meeting" && (
                <div>
                  <label className={flabel}>Meeting *</label>
                  <select required value={form.meetingId} onChange={(e) => setForm({ ...form, meetingId: e.target.value })} className={field}>
                    <option value="">Choose the meeting this memory belongs to</option>
                    {meetings.map((mt) => <option key={mt.id} value={mt.id}>{mt.title}</option>)}
                  </select>
                </div>
              )}
            </div>
            {error && <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-2.5 text-sm text-red-200">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button disabled={busy} className="flex-1 rounded-lg bg-primary py-3 font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">{busy ? "Saving…" : form.id ? "Save changes" : "Add memory"}</button>
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-line px-5 font-medium transition-colors duration-150 hover:bg-panel">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {viewFile && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setViewFile(null)}>
          <div onClick={(e) => e.stopPropagation()} className="my-8 w-full max-w-2xl rounded-2xl border border-line bg-surface p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold">{viewFile.name}</h2>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
                  {formatSize(viewFile.size)} · {viewFile.mime || "text/plain"} · added {new Date(viewFile.createdAt).toLocaleString()}
                </p>
              </div>
              <button onClick={() => setViewFile(null)} className="rounded-lg border border-line p-2 text-muted transition-colors duration-150 hover:bg-panel hover:text-ink" aria-label="Close">
                <X size={15} strokeWidth={1.5} />
              </button>
            </div>
            <pre className="mt-4 max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-panel p-4 text-sm leading-relaxed text-secondary">{viewFile.content}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
