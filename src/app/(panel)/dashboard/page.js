"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Plus, Square } from "lucide-react";
import { api } from "@/lib/api";

function Widget({ label, value, sub, accent }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-2 font-mono text-[32px] font-medium leading-none tabular-nums ${accent ? "text-primary" : ""}`}>{value}</p>
      {sub && <p className="mt-2 text-xs text-muted">{sub}</p>}
    </div>
  );
}

const PHASES = [
  { done: true, label: <><b>Phase 1</b> — Foundation, Owner auth, dashboard</> },
  { done: true, label: <><b>Phase 2</b> — Provider connections (OpenAI, Gemini, Claude, DeepSeek)</> },
  { done: true, label: <><b>Phase 3</b> — Agent organization (profiles, departments & permissions)</> },
  { done: true, label: <><b>Phase 4</b> — Meeting engine</> },
  { done: true, label: <><b>Phase 5</b> — Task automation & approvals</> },
  { done: true, label: <><b>Phase 6</b> — Memory & knowledge</> },
  { done: true, label: <><b>Phase 7</b> — Android app</> },
  { done: true, label: <><b>Phase 8</b> — Voice</> },
  { done: true, label: <><b>Phase 9</b> — Production hardening</> },
];

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/stats").then(setStats).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">Your whole AI organization at a glance</p>
        </div>
        <div className="flex gap-2">
          <Link href="/members" className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim">
            <Plus size={16} strokeWidth={1.5} />
            Add AI Member
          </Link>
          <Link href="/meetings" className="rounded-lg border border-line bg-panel px-4 py-2 text-sm font-medium transition-colors duration-150 hover:bg-surface">Meeting Rooms</Link>
        </div>
      </div>

      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">Could not reach the server: {error}. Is the NexoraMeet server running?</p>}
      {!stats && !error && <p className="text-sm text-muted">Loading…</p>}

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Widget label="Total agents" value={stats.totalAgents} sub={`${stats.departmentCount} departments`} accent />
            <Widget label="Active agents" value={stats.activeAgents} sub="Working or in a meeting right now" />
            <Widget label="Current meetings" value={stats.currentMeetings} sub={`${stats.totalMeetings} meetings total`} />
            <Widget label="Pending tasks" value={stats.pendingTasks} sub={`${stats.totalTasks} tasks total`} />
            <Widget label="Pending approvals" value={stats.pendingApprovals} sub="Waiting for your decision" />
            <Widget label="Memories" value={stats.totalMemories} sub="Across all three scopes" />
            <Widget label="API tokens used" value={stats.totalTokens.toLocaleString()} sub="All providers, all time" />
            <Widget label="Estimated cost" value={"$" + Number(stats.estimatedCost).toFixed(2)} sub="All providers, all time" />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-5">
            <section className="rounded-2xl border border-line bg-panel p-5 lg:col-span-3">
              <h2 className="text-base font-medium">Recent Activity</h2>
              {stats.recentActivity.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No activity yet. Everything you and your agents do will appear here.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {stats.recentActivity.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface px-3 py-2.5 text-sm">
                      <span>
                        <span className="font-medium">{a.action}</span>
                        {a.detail && <span className="text-secondary"> — {a.detail}</span>}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted">{new Date(a.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-2xl border border-line bg-panel p-5 lg:col-span-2">
              <h2 className="text-base font-medium">Build Progress</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {PHASES.map((p, i) => (
                  <li key={i} className={`flex items-start gap-2.5 ${p.done ? "" : "text-muted"}`}>
                    <span className="grid w-5 shrink-0 place-items-center pt-0.5">
                      {p.done
                        ? <Check size={16} strokeWidth={1.5} className="text-primary" />
                        : <Square size={13} strokeWidth={1.5} className="text-muted" />}
                    </span>
                    <span>{p.label}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
