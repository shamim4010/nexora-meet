"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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

const STATUS_STYLE = {
  live: "bg-primary/15 text-primary",
  paused: "bg-amber-500/15 text-amber-200",
  ended: "bg-white/10 text-muted",
  scheduled: "bg-sky-500/15 text-sky-200",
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

  const field = "w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm";
  const label = "mb-1 block text-[11px] font-semibold tracking-wide text-muted";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Meeting Rooms</h1>
          <p className="mt-1 text-sm text-muted">
            Open Council, Directed and Task meetings with bounded discussion rounds — agents discuss, disagree and
            produce a final report for you.
          </p>
        </div>
        <button onClick={() => { setForm({ ...EMPTY }); setError(""); }} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-black hover:brightness-110">+ New Meeting</button>
      </div>

      {error && !form && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      {loading ? (
        <div className="glass rounded-2xl p-10 text-center text-sm text-muted">Loading meetings…</div>
      ) : meetings.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center">
          <p className="text-4xl">🏛️</p>
          <p className="mt-3 font-display text-lg font-bold">No meetings yet</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Create a room, invite agents, set the round and token limits, and watch them discuss, challenge each
            other and produce a final report.
          </p>
          <button onClick={() => setForm({ ...EMPTY })} className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-black hover:brightness-110">Create the first meeting</button>
        </div>
      ) : (
        <div className="space-y-3">
          {meetings.map((m) => (
            <article key={m.id} className="glass rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-bold">{m.title}</h2>
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-muted">{m.mode}</span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[m.status] || "bg-white/10 text-muted"}`}>{m.status}</span>
                </div>
                <Link href={"/meetings/" + m.id} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-black hover:brightness-110">Open</Link>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{m.objective || "No objective set."}</p>
              <p className="mt-2 text-xs text-muted">
                {m.memberCount} members · {m.messageCount} messages · {new Date(m.createdAt).toLocaleString()}
              </p>
            </article>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {MODES.map(([key, title, text]) => (
          <article key={key} className="rounded-2xl border border-line p-5">
            <h3 className="font-display text-sm font-bold">{title}</h3>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </article>
        ))}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4" onClick={() => setForm(null)}>
          <form onSubmit={create} onClick={(e) => e.stopPropagation()} className="glass my-8 w-full max-w-2xl rounded-3xl p-6">
            <h2 className="font-display text-xl font-bold">New Meeting</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className={label}>TITLE *</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder="e.g. Q3 strategy review" />
              </div>
              <div>
                <label className={label}>MODE</label>
                <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className={field}>
                  {MODES.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
                </select>
                <p className="mt-1 text-[11px] text-muted">{MODES.find(([k]) => k === form.mode)[2]}</p>
              </div>
              <div>
                <label className={label}>OBJECTIVE</label>
                <textarea rows={3} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} className={field} placeholder="What should this meeting decide or produce?" />
              </div>
              <div>
                <label className={label}>PARTICIPANTS</label>
                {agents.length === 0 ? (
                  <p className="text-sm text-muted">No agents yet — create agents in AI Members first.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {agents.map((a) => (
                      <label key={a.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                        <input type="checkbox" checked={form.agentIds.includes(a.id)} onChange={() => toggleAgent(a.id)} className="h-4 w-4 accent-[#00E58B]" />
                        <span className="text-lg">{a.avatar || "🤖"}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{a.displayName}</span>
                          <span className="block truncate text-[11px] text-muted">
                            {a.jobTitle || "No title"}{a.connection && a.model ? "" : " · no connection/model — will be skipped"}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <fieldset className="rounded-2xl border border-line p-4">
                <legend className="px-2 text-xs font-semibold tracking-wide text-muted">LIMITS</legend>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["maxRounds", "MAX ROUNDS", 1, 20],
                    ["maxResponses", "MAX RESPONSES", 1, 500],
                    ["maxDurationSec", "MAX DURATION (SEC)", 60, 86400],
                    ["tokenBudget", "TOKEN BUDGET", 1000, 2000000],
                    ["maxConcurrent", "MAX CONCURRENT", 1, 8],
                  ].map(([key, text, min, max]) => (
                    <div key={key}>
                      <label className={label}>{text}</label>
                      <input type="number" min={min} max={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={field} />
                    </div>
                  ))}
                </div>
              </fieldset>
            </div>
            {error && <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}
            <div className="mt-6 flex gap-2">
              <button disabled={busy} className="flex-1 rounded-xl bg-primary py-3 font-semibold text-black hover:brightness-110 disabled:opacity-50">{busy ? "Creating…" : "Create meeting"}</button>
              <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-line px-5 font-medium">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
