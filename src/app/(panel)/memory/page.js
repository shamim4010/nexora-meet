"use client";

import { useEffect, useState } from "react";
import { Bot, Landmark, Network } from "lucide-react";
import { api } from "@/lib/api";

const SCOPES = [
  { key: "agent", Icon: Bot, title: "Individual Agent Memory", text: "Private knowledge that belongs to one agent only. Other agents can never read it without your permission." },
  { key: "shared", Icon: Network, title: "Shared Council Memory", text: "Knowledge every authorized agent can use: facts, decisions and references for the whole organization." },
  { key: "meeting", Icon: Landmark, title: "Meeting Memory", text: "Transcripts, decisions, summaries and follow-up tasks from every council meeting." },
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
        <h1 className="font-display text-3xl font-semibold">Memory & Knowledge</h1>
        <p className="mt-1 text-sm text-muted">
          Three separated memory scopes with Owner-controlled access. Retrieval and knowledge uploads arrive in <b>Phase 6</b>.
        </p>
      </div>
      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {SCOPES.map(({ key, Icon, title, text }) => (
          <article key={key} className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-secondary">
                <Icon size={20} strokeWidth={1.5} />
              </div>
              <span className="font-mono text-xs tabular-nums text-muted">
                {memories.filter((m) => m.scope === key).length} items
              </span>
            </div>
            <h2 className="mt-4 text-base font-medium">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-secondary">{text}</p>
          </article>
        ))}
      </div>
      {memories.length > 0 && (
        <div className="mt-6 space-y-3">
          {memories.map((m) => (
            <article key={m.id} className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-sm font-medium">{m.title}</h3>
              <p className="mt-1 text-sm text-secondary">{m.content}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
