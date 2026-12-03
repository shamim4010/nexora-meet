"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { io } from "socket.io-client";
import { api, API_URL, getToken } from "@/lib/api";

const STATUS_STYLE = {
  live: "bg-primary/15 text-primary",
  paused: "bg-amber-500/15 text-amber-200",
  ended: "bg-white/10 text-muted",
  scheduled: "bg-sky-500/15 text-sky-200",
};

const KIND_STYLE = {
  agreement: "bg-primary/15 text-primary",
  disagreement: "bg-red-500/15 text-red-300",
  challenge: "bg-amber-500/15 text-amber-200",
  review: "bg-sky-500/15 text-sky-200",
};

export default function MeetingRoomPage() {
  const params = useParams();
  const id = params.id;
  const [meeting, setMeeting] = useState(null);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [agentStates, setAgentStates] = useState({}); // agentId -> "thinking" | "idle"
  const [draft, setDraft] = useState("");
  const [respondIds, setRespondIds] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const timelineRef = useRef(null);
  const statusRef = useRef(null);
  statusRef.current = meeting ? meeting.status : null;

  const load = useCallback(async () => {
    try {
      const d = await api("/api/meetings/" + id);
      setMeeting(d.meeting);
      setMembers(d.members);
      setMessages(d.messages);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Live updates over Socket.IO (room "meeting:<id>").
  useEffect(() => {
    const socket = io(API_URL, { auth: { token: getToken() }, transports: ["websocket", "polling"] });
    socket.on("connect", () => socket.emit("meeting:join", id));
    socket.on("meeting:message", (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    socket.on("meeting:status", ({ status }) => {
      setMeeting((m) => (m ? { ...m, status } : m));
      if (status === "ended") load();
    });
    socket.on("meeting:agent", ({ agentId, state }) => {
      setAgentStates((prev) => ({ ...prev, [agentId]: state }));
    });
    socket.on("meeting:report", ({ summary }) => {
      setMeeting((m) => (m ? { ...m, summary } : m));
    });
    return () => { socket.disconnect(); };
  }, [id, load]);

  // Polling fallback while the meeting is live or paused.
  useEffect(() => {
    const t = setInterval(() => {
      if (statusRef.current === "live" || statusRef.current === "paused") load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  // Auto-scroll the timeline to the newest message.
  useEffect(() => {
    const el = timelineRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function act(action) {
    setBusy(true);
    setError("");
    try {
      const r = await api(`/api/meetings/${id}/${action}`, { method: "POST" });
      setMeeting(r.meeting);
      if (action === "end") await load();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  function endMeeting() {
    if (!window.confirm("End this meeting now? The final report will be generated.")) return;
    act("end");
  }

  async function send(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    setError("");
    try {
      const r = await api(`/api/meetings/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: draft.trim(), ...(meeting.mode === "directed" && respondIds.length ? { respondAgentIds: respondIds } : {}) }),
      });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const add = [r.message, ...(r.replies || [])].filter((m) => m && !seen.has(m.id));
        return [...prev, ...add];
      });
      setDraft("");
      setRespondIds([]);
      if (meeting.mode === "directed") await load();
    } catch (err) {
      setError(err.message);
    }
    setSending(false);
  }

  async function exportMd() {
    try {
      const res = await fetch(`${API_URL}/api/meetings/${id}/export`, {
        headers: { Authorization: "Bearer " + getToken() },
      });
      if (!res.ok) throw new Error("Export failed (" + res.status + ")");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (meeting.title || "meeting").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".md";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    }
  }

  if (!meeting) {
    return (
      <div>
        <Link href="/meetings" className="text-sm text-muted hover:text-primary">← Back to Meeting Rooms</Link>
        {error
          ? <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
          : <div className="glass mt-4 rounded-2xl p-10 text-center text-sm text-muted">Loading meeting…</div>}
      </div>
    );
  }

  const btn = "rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50";
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  return (
    <div>
      <Link href="/meetings" className="text-sm text-muted hover:text-primary">← Back to Meeting Rooms</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-extrabold">{meeting.title}</h1>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-muted">{meeting.mode}</span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[meeting.status] || "bg-white/10 text-muted"}`}>{meeting.status}</span>
          </div>
          {meeting.objective && <p className="mt-1 max-w-2xl text-sm text-muted">{meeting.objective}</p>}
          <p className="mt-1 text-xs text-muted">
            Limits: {meeting.maxRounds} rounds · {meeting.maxResponses} responses · {meeting.maxDurationSec}s · {meeting.tokenBudget.toLocaleString()} tokens · {meeting.maxConcurrent} concurrent
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(meeting.status === "scheduled" || meeting.status === "paused") && (
            <button disabled={busy} onClick={() => act(meeting.status === "paused" ? "resume" : "start")} className={`${btn} bg-primary text-black hover:brightness-110`}>
              {meeting.status === "paused" ? "Resume" : "Start"}
            </button>
          )}
          {meeting.status === "live" && (
            <button disabled={busy} onClick={() => act("pause")} className={`${btn} border border-line hover:border-amber-400/50`}>Pause</button>
          )}
          {meeting.status !== "ended" && (
            <button disabled={busy} onClick={endMeeting} className={`${btn} border border-line text-red-300 hover:border-red-400/40`}>End</button>
          )}
          <button onClick={exportMd} className={`${btn} border border-line hover:border-primary/50`}>Export .md</button>
        </div>
      </div>

      {error && <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <div className="mt-5 grid gap-4 lg:grid-cols-[280px_1fr]">
        {/* Participants */}
        <aside className="glass h-fit rounded-2xl p-4">
          <h2 className="font-display text-sm font-bold">Participants</h2>
          <div className="mt-3 space-y-2">
            {members.length === 0 && <p className="text-sm text-muted">No participants.</p>}
            {members.map((m) => {
              const live = agentStates[m.id] === "thinking";
              return (
                <div key={m.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel/60 px-3 py-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-lg">{m.avatar || (m.displayName || "?").slice(0, 1)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{m.displayName}</p>
                    <p className="truncate text-xs text-muted">
                      {m.jobTitle || "No title"}{m.departmentName ? ` · ${m.departmentName}` : ""}
                    </p>
                    <p className="text-[11px] text-muted">{m.messageCount} msgs · {Number(m.tokenCount).toLocaleString()} tokens</p>
                  </div>
                  {live ? (
                    <span className="shrink-0 animate-pulse rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">thinking…</span>
                  ) : (
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${m.ready ? "bg-primary/15 text-primary" : "bg-white/10 text-muted"}`}>
                      {m.ready ? "idle" : "no connection"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Timeline + composer */}
        <section className="flex min-h-[480px] flex-col">
          <div ref={timelineRef} className="glass max-h-[62vh] flex-1 space-y-3 overflow-y-auto rounded-2xl p-4">
            {messages.length === 0 && (
              <p className="py-10 text-center text-sm text-muted">
                No messages yet. {meeting.status === "scheduled" ? "Start the meeting to begin the discussion." : ""}
              </p>
            )}
            {messages.map((m) => {
              if (m.senderType === "system") {
                return <p key={m.id} className="py-1 text-center text-xs italic text-muted">{m.body}</p>;
              }
              if (m.senderType === "owner") {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary/15 px-4 py-3">
                      <p className="text-[11px] font-semibold text-primary">Owner · {new Date(m.createdAt).toLocaleTimeString()}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
                    </div>
                  </div>
                );
              }
              const sender = memberById[m.senderId];
              return (
                <div key={m.id} className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-panel/70 px-4 py-3">
                    <p className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span>{sender ? sender.avatar || "🤖" : "🤖"} {m.senderName}</span>
                      {KIND_STYLE[m.kind] && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${KIND_STYLE[m.kind]}`}>{m.kind}</span>}
                      <span className="font-normal text-muted">{new Date(m.createdAt).toLocaleTimeString()}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {meeting.status !== "ended" ? (
            <form onSubmit={send} className="mt-3">
              {meeting.mode === "directed" && meeting.status === "live" && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold tracking-wide text-muted">ASK TO RESPOND:</span>
                  {members.map((m) => (
                    <label key={m.id} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs">
                      <input
                        type="checkbox"
                        checked={respondIds.includes(m.id)}
                        onChange={(e) => setRespondIds((prev) => (e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)))}
                        className="h-3.5 w-3.5 accent-[#00E58B]"
                      />
                      {m.displayName}
                    </label>
                  ))}
                  <span className="text-[11px] text-muted">— or @mention a name in your message.</span>
                </div>
              )}
              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={meeting.mode === "directed" ? "Message the room — pick who responds, or @mention them…" : "Message the room…"}
                  className="flex-1 rounded-xl border border-line bg-panel px-3 py-2.5 text-sm"
                />
                <button disabled={sending || !draft.trim()} className="rounded-xl bg-primary px-5 font-semibold text-black hover:brightness-110 disabled:opacity-50">
                  {sending ? "…" : "Send"}
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-3 text-center text-sm text-muted">This meeting has ended.</p>
          )}

          {meeting.summary && (
            <div className="glass mt-4 rounded-2xl p-5">
              <h2 className="font-display text-base font-bold">Final Report</h2>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{meeting.summary}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
