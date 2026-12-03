"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function AnalyticsPage() {
  const [stats, setStats] = useState(null);
  const [agents, setAgents] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api("/api/stats"), api("/api/agents")])
      .then(([s, a]) => {
        setStats(s);
        setAgents(a.agents);
      })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Analytics & Usage</h1>
        <p className="mt-1 text-sm text-muted">Token consumption, estimated API cost and agent performance. Numbers fill in as agents start working in Phase 2 and beyond.</p>
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="glass rounded-2xl p-5">
            <p className="text-xs font-semibold tracking-wide text-muted">TOTAL TOKENS</p>
            <p className="mt-2 font-display text-3xl font-extrabold text-primary">{stats.totalTokens.toLocaleString()}</p>
          </div>
          <div className="glass rounded-2xl p-5">
            <p className="text-xs font-semibold tracking-wide text-muted">ESTIMATED COST</p>
            <p className="mt-2 font-display text-3xl font-extrabold">${Number(stats.estimatedCost).toFixed(2)}</p>
          </div>
          <div className="glass rounded-2xl p-5">
            <p className="text-xs font-semibold tracking-wide text-muted">PENDING APPROVALS</p>
            <p className="mt-2 font-display text-3xl font-extrabold">{stats.pendingApprovals}</p>
          </div>
        </div>
      )}
      <section className="glass mt-6 rounded-2xl p-5">
        <h2 className="font-display text-base font-bold">Agent Performance</h2>
        {agents.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No agents yet. Add members from the AI Members page and their runs, tokens and cost will be tracked here.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 pr-4">Agent</th>
                  <th className="py-2 pr-4">Provider</th>
                  <th className="py-2 pr-4">Runs</th>
                  <th className="py-2 pr-4">Tokens</th>
                  <th className="py-2">Cost</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id} className="border-b border-line/50">
                    <td className="py-2.5 pr-4 font-medium">{a.avatar || "🤖"} {a.displayName}</td>
                    <td className="py-2.5 pr-4 text-muted">{a.provider ? a.provider.name : "—"}</td>
                    <td className="py-2.5 pr-4">{a.stats.runs}</td>
                    <td className="py-2.5 pr-4">{a.stats.tokens.toLocaleString()}</td>
                    <td className="py-2.5">${Number(a.stats.cost).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
