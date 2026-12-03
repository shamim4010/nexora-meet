"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

function Widget({ label, value, sub, accent }) {
  return (
    <div className="glass rounded-2xl p-5">
      <p className="text-xs font-semibold tracking-wide text-muted">{label}</p>
      <p className={`mt-2 font-display text-3xl font-extrabold ${accent ? "text-primary" : ""}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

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
          <h1 className="font-display text-3xl font-extrabold">Command Dashboard</h1>
          <p className="mt-1 text-sm text-muted">Your whole AI organization at a glance.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/members" className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-black hover:brightness-110">+ Add AI Member</Link>
          <Link href="/meetings" className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-primary/50">Meeting Rooms</Link>
        </div>
      </div>

      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">Could not reach the server: {error}. Is the NexoraMeet server running?</p>}
      {!stats && !error && <p className="text-sm text-muted">Loading…</p>}

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Widget label="TOTAL AGENTS" value={stats.totalAgents} sub={`${stats.departmentCount} departments`} accent />
            <Widget label="ACTIVE AGENTS" value={stats.activeAgents} sub="Working or in a meeting right now" />
            <Widget label="CURRENT MEETINGS" value={stats.currentMeetings} sub={`${stats.totalMeetings} meetings total`} />
            <Widget label="PENDING TASKS" value={stats.pendingTasks} sub={`${stats.totalTasks} tasks total`} />
            <Widget label="PENDING APPROVALS" value={stats.pendingApprovals} sub="Waiting for your decision" />
            <Widget label="MEMORIES" value={stats.totalMemories} sub="Across all three scopes" />
            <Widget label="API TOKENS USED" value={stats.totalTokens.toLocaleString()} sub="All providers, all time" />
            <Widget label="ESTIMATED COST" value={"$" + Number(stats.estimatedCost).toFixed(2)} sub="All providers, all time" />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-5">
            <section className="glass rounded-2xl p-5 lg:col-span-3">
              <h2 className="font-display text-base font-bold">Recent Activity</h2>
              {stats.recentActivity.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No activity yet. Everything you and your agents do will appear here.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {stats.recentActivity.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
                      <span>
                        <span className="font-medium">{a.action}</span>
                        {a.detail && <span className="text-muted"> — {a.detail}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-muted">{new Date(a.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="glass rounded-2xl p-5 lg:col-span-2">
              <h2 className="font-display text-base font-bold">Build Progress</h2>
              <ul className="mt-3 space-y-2 text-sm">
                <li>✅ <b>Phase 1</b> — Foundation, Owner auth, dashboard</li>
                <li className="text-muted">⬜ Phase 2 — Provider connections (OpenAI, Gemini, Claude, DeepSeek)</li>
                <li className="text-muted">⬜ Phase 3 — Agent organization (in progress: profiles & departments live)</li>
                <li className="text-muted">⬜ Phase 4 — Meeting engine</li>
                <li className="text-muted">⬜ Phase 5 — Task automation & approvals</li>
                <li className="text-muted">⬜ Phase 6 — Memory & knowledge</li>
                <li className="text-muted">⬜ Phase 7 — Android app</li>
                <li className="text-muted">⬜ Phase 8 — Voice</li>
                <li className="text-muted">⬜ Phase 9 — Production hardening</li>
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
