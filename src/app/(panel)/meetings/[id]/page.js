"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { io } from "socket.io-client";
import { ArrowLeft } from "lucide-react";
import { api, API_URL, getToken } from "@/lib/api";

const STATUS_DOT = {
  live: "bg-primary animate-pulse",
  paused: "bg-amber-400",
  ended: "bg-muted",
  scheduled: "bg-secondary",
};

const KIND_DOT = {
  agreement: "bg-primary",
  disagreement: "bg-red-400",
  challenge: "bg-amber-400",
  review: "bg-[#8A94A6]",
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
        <Link href="/meetings" className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors duration-150 hover:text-ink">
          <ArrowLeft size={16} strokeWidth={1.5} />
          Back to Meeting Rooms
        </Link>
        {error
          ? <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>
          : <div className="mt-4 rounded-2xl border border-line bg-panel p-10 text-center text-sm text-muted">Loading meeting…</div>}
      </div>
    );
  }

  const btn = "rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 disabled:opacity-50";
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));

  return (
    <div>
      <Link href="/meetings" className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors duration-150 hover:text-ink">
        <ArrowLeft size={16} strokeWidth={1.5} />
        Back to Meeting Rooms
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-semibold">{meeting.title}</h1>
            <span className="font-mono text-xs text-muted">{meeting.mode}</span>
            <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[meeting.status] || "bg-muted"}`} />
              {meeting.status}
            </span>
          </div>
          {meeting.objective && <p className="mt-1 max-w-2xl text-sm text-secondary">{meeting.objective}</p>}
          <p className="mt-1.5 font-mono text-xs tabular-nums text-muted">
            Limits: {meeting.maxRounds} rounds · {meeting.maxResponses} responses · {meeting.maxDurationSec}s · {meeting.tokenBudget.toLocaleString()} tokens · {meeting.maxConcurrent} concurrent
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(meeting.status === "scheduled" || meeting.status === "paused") && (
            <button disabled={busy} onClick={() => act(meeting.status === "paused" ? "resume" : "start")} className={`${btn} bg-primary text-black hover:bg-primarydim`}>
              {meeting.status === "paused" ? "Resume" : "Start"}
            </button>
          )}
          {meeting.status === "live" && (
            <button disabled={busy} onClick={() => act("pause")} className={`${btn} border border-line bg-surface hover:bg-raised`}>Pause</button>
          )}
          {meeting.status !== "ended" && (
            <button disabled={busy} onClick={endMeeting} className={`${btn} border border-line text-red-300 hover:border-red-400/40 hover:bg-red-500/[0.06]`}>End</button>
          )}
          <button onClick={exportMd} className={`${btn} border border-line bg-surface hover:bg-raised`}>Export .md</button>
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="mt-5 grid gap-4 lg:grid-cols-[280px_1fr]">
        {/* Participants */}
        <aside className="h-fit rounded-2xl border border-line bg-panel p-4">
          <h2 className="text-sm font-medium">Participants</h2>
          <div className="mt-3 space-y-2">
            {members.length === 0 && <p className="text-sm text-muted">No participants.</p>}
            {members.map((m) => {
              const live = agentStates[m.id] === "thinking";
              return (
                <div key={m.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-panel text-lg">{m.avatar || (m.displayName || "?").slice(0, 1)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.displayName}</p>
                    <p className="truncate text-xs text-muted">
                      {m.jobTitle || "No title"}{m.departmentName ? ` · ${m.departmentName}` : ""}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-muted">{m.messageCount} msgs · {Number(m.tokenCount).toLocaleString()} tokens</p>
                  </div>
                  {live ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-secondary">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                      Thinking
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-secondary">
                      <span className={`h-1.5 w-1.5 rounded-full ${m.ready ? "bg-primary" : "bg-muted"}`} />
                      {m.ready ? "Idle" : "No connection"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Timeline + composer */}
        <section className="flex min-h-[480px] flex-col">
          <div ref={timelineRef} className="max-h-[62vh] flex-1 space-y-3 overflow-y-auto rounded-2xl border border-line bg-panel p-4">
            {messages.length === 0 && (
              <p className="py-10 text-center text-sm text-muted">
                No messages yet. {meeting.status === "scheduled" ? "Start the meeting to begin the discussion." : ""}
              </p>
            )}
            {messages.map((m) => {
              if (m.senderType === "system") {
                return <p key={m.id} className="py-1 text-center text-xs text-muted">{m.body}</p>;
              }
              if (m.senderType === "owner") {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md border border-primary/20 bg-primary/[0.08] px-4 py-3">
                      <p className="flex items-baseline gap-2 text-xs">
                        <span className="font-medium text-primary">Owner</span>
                        <span className="font-mono text-muted">{new Date(m.createdAt).toLocaleTimeString()}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{m.body}</p>
                    </div>
                  </div>
                );
              }
              const sender = memberById[m.senderId];
              return (
                <div key={m.id} className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3">
                    <p className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium">{sender ? sender.avatar || "🤖" : "🤖"} {m.senderName}</span>
                      {KIND_DOT[m.kind] && (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-xs text-secondary">
                          <span className={`h-1.5 w-1.5 rounded-full ${KIND_DOT[m.kind]}`} />
                          {m.kind}
                        </span>
                      )}
                      <span className="font-mono text-muted">{new Date(m.createdAt).toLocaleTimeString()}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{m.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {meeting.status !== "ended" ? (
            <form onSubmit={send} className="mt-3">
              {meeting.mode === "directed" && meeting.status === "live" && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted">Ask to respond:</span>
                  {members.map((m) => (
                    <label key={m.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs transition-colors duration-150 hover:bg-surface">
                      <input
                        type="checkbox"
                        checked={respondIds.includes(m.id)}
                        onChange={(e) => setRespondIds((prev) => (e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)))}
                        className="h-3.5 w-3.5 accent-[#00E58B]"
                      />
                      {m.displayName}
                    </label>
                  ))}
                  <span className="text-xs text-muted">— or @mention a name in your message</span>
                </div>
              )}
              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={meeting.mode === "directed" ? "Message the room — pick who responds, or @mention them…" : "Message the room…"}
                  className="flex-1 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm"
                />
                <button disabled={sending || !draft.trim()} className="rounded-lg bg-primary px-5 font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">
                  {sending ? "…" : "Send"}
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-3 text-center text-sm text-muted">This meeting has ended.</p>
          )}

          {meeting.summary && (
            <div className="mt-4 rounded-2xl border border-line bg-panel p-5">
              <h2 className="font-display text-base font-semibold">Final Report</h2>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-secondary">{meeting.summary}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
