"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/meetings").then((m) => setMeetings(m.meetings)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Meeting Rooms</h1>
        <p className="mt-1 text-sm text-muted">
          Open Council, Directed and Task meetings with bounded discussion rounds. The live meeting engine arrives in{" "}
          <b>Phase 4</b>, once providers are connected in Phase 2.
        </p>
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      {meetings.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center">
          <p className="text-4xl">🏛️</p>
          <p className="mt-3 font-display text-lg font-bold">No meetings yet</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            When the meeting engine lands, you will create a room here, invite agents, set the round and token limits,
            and watch them discuss, disagree and produce a final report for your approval.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {meetings.map((m) => (
            <article key={m.id} className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold">{m.title}</h2>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-muted">{m.status}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{m.objective || "No objective set."}</p>
            </article>
          ))}
        </div>
      )}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          ["Open Council", "Agents contribute freely, respond to each other and challenge ideas within your limits."],
          ["Directed Meeting", "You choose exactly which agents respond, and in what order."],
          ["Task Meeting", "You give one objective; the orchestrator splits the work across the right agents."],
        ].map(([title, text]) => (
          <article key={title} className="rounded-2xl border border-line p-5">
            <h3 className="font-display text-sm font-bold">{title}</h3>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
