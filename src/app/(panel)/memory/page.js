"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SCOPES = [
  { key: "agent", icon: "🤖", title: "Individual Agent Memory", text: "Private knowledge that belongs to one agent only. Other agents can never read it without your permission." },
  { key: "shared", icon: "🌐", title: "Shared Council Memory", text: "Knowledge every authorized agent can use: facts, decisions and references for the whole organization." },
  { key: "meeting", icon: "🏛️", title: "Meeting Memory", text: "Transcripts, decisions, summaries and follow-up tasks from every council meeting." },
];

export default function MemoryPage() {
  const [memories, setMemories] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/memories").then((m) => setMemories(m.memories)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Memory & Knowledge</h1>
        <p className="mt-1 text-sm text-muted">
          Three separated memory scopes with Owner-controlled access. Retrieval and knowledge uploads arrive in <b>Phase 6</b>.
        </p>
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {SCOPES.map((s) => (
          <article key={s.key} className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-2xl">{s.icon}</span>
              <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary">
                {memories.filter((m) => m.scope === s.key).length} items
              </span>
            </div>
            <h2 className="mt-3 font-display text-base font-bold">{s.title}</h2>
            <p className="mt-1 text-sm text-muted">{s.text}</p>
          </article>
        ))}
      </div>
      {memories.length > 0 && (
        <div className="mt-6 space-y-3">
          {memories.map((m) => (
            <article key={m.id} className="glass rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold">{m.title}</h3>
              <p className="mt-1 text-sm text-muted">{m.content}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
