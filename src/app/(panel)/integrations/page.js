"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function IntegrationsPage() {
  const [providers, setProviders] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      const p = await api("/api/providers");
      setProviders(p.providers);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function toggle(p) {
    try {
      await api("/api/providers/" + p.id, { method: "PATCH", body: JSON.stringify({ enabled: !p.enabled }) });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Integrations</h1>
        <p className="mt-1 text-sm text-muted">
          AI providers your council can draw agents from. API credential connections, model lists and connection
          testing arrive in <b>Phase 2</b>. Keys will be encrypted on the server and never shown in the browser.
        </p>
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {providers.map((p) => (
          <article key={p.id} className="glass rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold">{p.name}</h2>
                <p className="text-xs uppercase tracking-wide text-muted">{p.kind}</p>
              </div>
              <button
                onClick={() => toggle(p)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${p.enabled ? "bg-primary/15 text-primary" : "bg-white/10 text-muted"}`}
              >
                {p.enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Connections</dt><dd>{p.connectionCount}</dd></div>
              <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Agents using it</dt><dd>{p.agentCount}</dd></div>
              {p.baseUrl && <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">API base</dt><dd className="truncate">{p.baseUrl}</dd></div>}
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
}
