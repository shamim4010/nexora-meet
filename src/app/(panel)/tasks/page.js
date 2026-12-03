"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const STATUSES = ["pending", "assigned", "in_progress", "under_review", "needs_approval", "completed", "failed", "cancelled"];

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/tasks").then((t) => setTasks(t.tasks)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Tasks & Projects</h1>
        <p className="mt-1 text-sm text-muted">
          Single and multi-agent tasks with dependencies, peer review and Owner approval. The task engine arrives in{" "}
          <b>Phase 5</b>.
        </p>
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      <div className="mb-6 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <span key={s} className="rounded-full border border-line px-3 py-1 text-xs text-muted">
            {s.replace(/_/g, " ")} · {tasks.filter((t) => t.status === s).length}
          </span>
        ))}
      </div>
      {tasks.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center">
          <p className="text-4xl">✅</p>
          <p className="mt-3 font-display text-lg font-bold">No tasks yet</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Tasks you create will be assigned to agents or teams, executed in sequence or in parallel, reviewed by
            peers, and verified by you before they count as completed. AI-generated plans alone never count as done work.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => (
            <article key={t.id} className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold">{t.title}</h2>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-muted">{t.status.replace(/_/g, " ")}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{t.description || ""}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
