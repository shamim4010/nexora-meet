"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Landmark, Plus } from "lucide-react";
import { api } from "@/lib/api";

const EMPTY = {
  title: "", mode: "open", objective: "", agentIds: [],
  maxRounds: 5, maxResponses: 50, maxDurationSec: 1800, tokenBudget: 100000, maxConcurrent: 3,
};

const MODES = [
  ["open", "Open Council", "Agents contribute freely, respond to each other and challenge ideas within your limits."],
  ["directed", "Directed Meeting", "Agents speak only when you ask them to — by checkbox or @mention."],
  ["task", "Task Meeting", "One objective: agents claim their part, then report progress and review each other."],
];

const STATUS_DOT = {
  live: "bg-primary animate-pulse",
  paused: "bg-amber-400",
  ended: "bg-muted",
  scheduled: "bg-secondary",
};

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState([]);
  const [agents, setAgents] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [m, a] = await Promise.all([api("/api/meetings"), api("/api/agents")]);
      setMeetings(m.meetings);
      setAgents(a.agents);
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  function toggleAgent(id) {
    setForm((f) => ({ ...f, agentIds: f.agentIds.includes(id) ? f.agentIds.filter((x) => x !== id) : [...f.agentIds, id] }));
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/meetings", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          mode: form.mode,
          objective: form.objective || null,
          agentIds: form.agentIds,
          maxRounds: Number(form.maxRounds),
          maxResponses: Number(form.maxResponses),
          maxDurationSec: Number(form.maxDurationSec),
          tokenBudget: Number(form.tokenBudget),
          maxConcurrent: Number(form.maxConcurrent),
        }),
      });
      setForm(null);
      await load();
      window.location.href = "/meetings/" + r.meeting.id;
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const field = "w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-sm";
  const label = "mb-1.5 block text-xs font-medium text-muted";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Meeting Rooms</h1>
          <p className="mt-1 text-sm text-muted">
            Open Council, Directed and Task meetings with bounded discussion rounds — agents discuss, disagree and
            produce a final report for you
          </p>
        </div>
        <button onClick={() => { setForm({ ...EMPTY }); setError(""); }} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">
          <Plus size={16} strokeWidth={1.5} />
          New Meeting
        </button>
      </div>

      {error && !form && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}

      {loading ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center text-sm text-muted">Loading meetings…</div>
      ) : meetings.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface text-muted">
            <Landmark size={24} strokeWidth={1.5} />
          </div>
          <p className="mt-4 font-display text-lg font-semibold">No meetings yet</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Create a room, invite agents, set the round and token limits, and watch them discuss, challenge each
            other and produce a final report.
          </p>
          <button onClick={() => setForm({ ...EMPTY })} className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">Create the first meeting</button>
        </div>
      ) : (
        <div className="space-y-3">
          {meetings.map((m) => (
            <article key={m.id} className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-medium">{m.title}</h2>
                  <span className="font-mono text-xs text-muted">{m.mode}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[m.status] || "bg-muted"}`} />
                    {m.status}
                  </span>
                </div>
                <Link href={"/meetings/" + m.id} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium transition-colors duration-150 hover:bg-raised">Open</Link>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-secondary">{m.objective || "No objective set"}</p>
              <p className="mt-2 font-mono text-xs tabular-nums text-muted">
                {m.memberCount} members · {m.messageCount} messages · {new Date(m.createdAt).toLocaleString()}
              </p>
            </article>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {MODES.map(([key, title, text]) => (
          <article key={key} className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-sm font-medium">{title}</h3>
            <p className="mt-1 text-sm text-secondary">{text}</p>
          </article>
        ))}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setForm(null)}>
          <form onSubmit={create} onClick={(e) => e.stopPropagation()} className="my-8 w-full max-w-2xl rounded-2xl border border-line bg-surface p-6">
            <h2 className="font-display text-xl font-semibold">New Meeting</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className={label}>Title *</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder="e.g. Q3 strategy review" />
              </div>
              <div>
                <label className={label}>Mode</label>
                <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className={field}>
                  {MODES.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
                </select>
                <p className="mt-1 text-xs text-muted">{MODES.find(([k]) => k === form.mode)[2]}</p>
              </div>
              <div>
                <label className={label}>Objective</label>
                <textarea rows={3} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} className={field} placeholder="What should this meeting decide or produce?" />
              </div>
              <div>
                <label className={label}>Participants</label>
                {agents.length === 0 ? (
                  <p className="text-sm text-muted">No agents yet — create agents in AI Members first.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {agents.map((a) => (
                      <label key={a.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm transition-colors duration-150 hover:bg-panel">
                        <input type="checkbox" checked={form.agentIds.includes(a.id)} onChange={() => toggleAgent(a.id)} className="h-4 w-4 accent-[#00E58B]" />
                        <span className="text-lg">{a.avatar || "🤖"}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{a.displayName}</span>
                          <span className="block truncate text-xs text-muted">
                            {a.jobTitle || "No title"}{a.connection && a.model ? "" : " · no connection/model — will be skipped"}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <fieldset className="rounded-xl border border-line p-4">
                <legend className="px-2 text-xs font-medium text-muted">Limits</legend>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["maxRounds", "Max rounds", 1, 20],
                    ["maxResponses", "Max responses", 1, 500],
                    ["maxDurationSec", "Max duration (sec)", 60, 86400],
                    ["tokenBudget", "Token budget", 1000, 2000000],
                    ["maxConcurrent", "Max concurrent", 1, 8],
                  ].map(([key, text, min, max]) => (
                    <div key={key}>
                      <label className={label}>{text}</label>
                      <input type="number" min={min} max={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={`${field} font-mono tabular-nums`} />
                    </div>
                  ))}
                </div>
              </fieldset>
            </div>
            {error && <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-2.5 text-sm text-red-200">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button disabled={busy} className="flex-1 rounded-lg bg-primary py-3 font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">{busy ? "Creating…" : "Create meeting"}</button>
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-line px-5 font-medium transition-colors duration-150 hover:bg-panel">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
