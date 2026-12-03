"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";

const field = "w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-sm";

function StatusChip({ status }) {
  if (status === "ok") return <span className="inline-flex items-center gap-1.5 text-xs text-secondary"><span className="h-1.5 w-1.5 rounded-full bg-primary" />Connected</span>;
  if (status === "error") return <span className="inline-flex items-center gap-1.5 text-xs text-secondary"><span className="h-1.5 w-1.5 rounded-full bg-red-400" />Error</span>;
  return <span className="inline-flex items-center gap-1.5 text-xs text-secondary"><span className="h-1.5 w-1.5 rounded-full bg-muted" />Untested</span>;
}

export default function IntegrationsPage() {
  const [providers, setProviders] = useState([]);
  const [connections, setConnections] = useState([]);
  const [error, setError] = useState("");
  const [formFor, setFormFor] = useState(null); // provider id with an open add-form
  const [form, setForm] = useState({ label: "", apiKey: "", baseUrl: "" });
  const [busy, setBusy] = useState(""); // connection id being tested / saved

  async function load() {
    try {
      const [p, c] = await Promise.all([api("/api/providers"), api("/api/connections")]);
      setProviders(p.providers);
      setConnections(c.connections);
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

  async function addConnection(provider) {
    setBusy("new-" + provider.id);
    setError("");
    try {
      await api("/api/connections", {
        method: "POST",
        body: JSON.stringify({ providerId: provider.id, label: form.label, apiKey: form.apiKey, baseUrl: form.baseUrl }),
      });
      setForm({ label: "", apiKey: "", baseUrl: "" });
      setFormFor(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  async function testConnection(c) {
    setBusy(c.id);
    setError("");
    try {
      const r = await api("/api/connections/" + c.id + "/test", { method: "POST" });
      if (!r.ok && r.error) setError(`${c.label}: ${r.error}`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }

  async function removeConnection(c) {
    if (!window.confirm(`Delete connection "${c.label}"? Agents using it will lose access.`)) return;
    try {
      await api("/api/connections/" + c.id, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  const byProvider = (pid) => connections.filter((c) => c.providerId === pid);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold">Integrations</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-secondary">
          Connect AI providers with API keys. Keys are encrypted on the server with AES-256-GCM and are never
          shown again after saving — only a masked hint. Use <b>Test</b> to verify a connection and fetch its
          model list.
        </p>
      </div>
      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {providers.map((p) => {
          const conns = byProvider(p.id);
          const isWebhook = p.slug === "webhook";
          const isCustom = p.slug === "custom";
          return (
            <article key={p.id} className="rounded-2xl border border-line bg-panel p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-medium">{p.name}</h2>
                  <p className="text-xs text-muted">{p.kind}</p>
                </div>
                <button
                  onClick={() => toggle(p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-secondary transition-colors duration-150 hover:bg-raised hover:text-ink"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${p.enabled ? "bg-primary" : "bg-muted"}`} />
                  {p.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Connections</dt><dd className="font-mono text-[13px] tabular-nums">{conns.length}</dd></div>
                <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Agents using it</dt><dd className="font-mono text-[13px] tabular-nums">{p.agentCount}</dd></div>
                {p.baseUrl && <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">API base</dt><dd className="truncate font-mono text-[13px]">{p.baseUrl}</dd></div>}
              </dl>

              <div className="mt-4 space-y-3">
                {conns.map((c) => (
                  <div key={c.id} className="rounded-xl border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{c.label}</span>
                      <StatusChip status={c.status} />
                      {c.secretMasked && <span className="font-mono text-xs text-muted">{c.secretMasked}</span>}
                    </div>
                    {c.baseUrl && <p className="mt-1 truncate font-mono text-xs text-muted">{c.baseUrl}</p>}
                    {c.status === "ok" && c.models.length > 0 && (
                      <p className="mt-1 font-mono text-xs tabular-nums text-muted">{c.models.length} models available</p>
                    )}
                    {c.status === "error" && c.lastError && (
                      <p className="mt-1 text-xs text-red-300">{c.lastError}</p>
                    )}
                    {c.models.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-medium text-secondary transition-colors duration-150 hover:text-ink">View models</summary>
                        <div className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                          {c.models.map((m) => (
                            <span key={m.id} className="rounded-md bg-raised px-2 py-0.5 font-mono text-xs">{m.id}</span>
                          ))}
                        </div>
                      </details>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => testConnection(c)}
                        disabled={busy === c.id}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50"
                      >
                        {busy === c.id ? "Testing..." : "Test connection"}
                      </button>
                      <button
                        onClick={() => removeConnection(c)}
                        className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-red-300 transition-colors duration-150 hover:border-red-400/40 hover:bg-red-500/[0.06]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}

                {formFor === p.id ? (
                  <div className="rounded-xl border border-line bg-surface p-4">
                    <div className="space-y-2.5">
                      <input className={field} placeholder="Label (e.g. Main account)" value={form.label}
                        onChange={(e) => setForm({ ...form, label: e.target.value })} />
                      {isWebhook ? (
                        <input className={field} placeholder="Webhook URL (https://...)" value={form.baseUrl}
                          onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
                      ) : (
                        <>
                          <input className={field} type="password" autoComplete="off" placeholder="API key"
                            value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
                          <input className={field} placeholder={isCustom ? "Base URL (required, e.g. https://api.example.com/v1)" : "Base URL override (optional)"}
                            value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
                        </>
                      )}
                      {isWebhook && (
                        <input className={field} type="password" autoComplete="off" placeholder="Signing secret (optional)"
                          value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
                      )}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => addConnection(p)}
                        disabled={busy === "new-" + p.id}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50"
                      >
                        {busy === "new-" + p.id ? "Saving..." : "Save connection"}
                      </button>
                      <button onClick={() => setFormFor(null)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:bg-panel">
                        Cancel
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-muted">The key is encrypted before it is stored and is never displayed again.</p>
                  </div>
                ) : (
                  <button
                    onClick={() => { setFormFor(p.id); setForm({ label: "", apiKey: "", baseUrl: "" }); }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-secondary transition-colors duration-150 hover:bg-raised hover:text-ink"
                  >
                    <Plus size={14} strokeWidth={1.5} />
                    Add connection
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
