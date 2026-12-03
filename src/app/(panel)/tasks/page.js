"use client";

import { useEffect, useState } from "react";
import { ListChecks } from "lucide-react";
import { api } from "@/lib/api";

const STATUSES = ["pending", "assigned", "in_progress", "under_review", "needs_approval", "completed", "failed", "cancelled"];

const STATUS_DOT = {
  completed: "bg-primary",
  failed: "bg-red-400",
  needs_approval: "bg-amber-400",
  in_progress: "bg-primary",
};

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/tasks").then((t) => setTasks(t.tasks)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold">Tasks & Projects</h1>
        <p className="mt-1 text-sm text-muted">
          Single and multi-agent tasks with dependencies, peer review and Owner approval. The task engine arrives in{" "}
          <b>Phase 5</b>.
        </p>
      </div>
      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}
      <div className="mb-6 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <span key={s} className="rounded-lg border border-line px-2.5 py-1.5 font-mono text-xs tabular-nums text-muted">
            {s.replace(/_/g, " ")} · {tasks.filter((t) => t.status === s).length}
          </span>
        ))}
      </div>
      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface text-muted">
            <ListChecks size={24} strokeWidth={1.5} />
          </div>
          <p className="mt-4 font-display text-lg font-semibold">No tasks yet</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
            Tasks you create will be assigned to agents or teams, executed in sequence or in parallel, reviewed by
            peers, and verified by you before they count as completed. AI-generated plans alone never count as done work.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => (
            <article key={t.id} className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-medium">{t.title}</h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[t.status] || "bg-muted"}`} />
                  {t.status.replace(/_/g, " ")}
                </span>
              </div>
              <p className="mt-1 text-sm text-secondary">{t.description || ""}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
