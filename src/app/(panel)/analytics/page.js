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
        <h1 className="font-display text-3xl font-semibold">Analytics & Usage</h1>
        <p className="mt-1 text-sm text-muted">Token consumption, estimated API cost and agent performance. Numbers fill in as agents start working in Phase 2 and beyond.</p>
      </div>
      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}
      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-panel p-5">
            <p className="text-xs font-medium text-muted">Total tokens</p>
            <p className="mt-2 font-mono text-[32px] font-medium leading-none tabular-nums text-primary">{stats.totalTokens.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-5">
            <p className="text-xs font-medium text-muted">Estimated cost</p>
            <p className="mt-2 font-mono text-[32px] font-medium leading-none tabular-nums">${Number(stats.estimatedCost).toFixed(2)}</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel p-5">
            <p className="text-xs font-medium text-muted">Pending approvals</p>
            <p className="mt-2 font-mono text-[32px] font-medium leading-none tabular-nums">{stats.pendingApprovals}</p>
          </div>
        </div>
      )}
      <section className="mt-6 rounded-2xl border border-line bg-panel p-5">
        <h2 className="text-base font-medium">Agent Performance</h2>
        {agents.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No agents yet. Add members from the AI Members page and their runs, tokens and cost will be tracked here.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-muted">
                  <th className="py-2 pr-4 font-medium">Agent</th>
                  <th className="py-2 pr-4 font-medium">Provider</th>
                  <th className="py-2 pr-4 text-right font-medium">Runs</th>
                  <th className="py-2 pr-4 text-right font-medium">Tokens</th>
                  <th className="py-2 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.id} className="border-b border-line transition-colors duration-150 last:border-0 hover:bg-surface/60">
                    <td className="py-2.5 pr-4 font-medium">{a.avatar || "🤖"} {a.displayName}</td>
                    <td className="py-2.5 pr-4 text-secondary">{a.provider ? a.provider.name : "—"}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[13px] tabular-nums">{a.stats.runs}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[13px] tabular-nums">{a.stats.tokens.toLocaleString()}</td>
                    <td className="py-2.5 text-right font-mono text-[13px] tabular-nums">${Number(a.stats.cost).toFixed(2)}</td>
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
