"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";

export default function SettingsPage() {
  const user = useAuth((s) => s.user);
  const [orgName, setOrgName] = useState("");
  const [stopped, setStopped] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const s = await api("/api/settings");
      setOrgName(s.orgName);
      setStopped(s.emergencyStop);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function saveName(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await api("/api/settings", { method: "PATCH", body: JSON.stringify({ orgName }) });
      setMsg("Organization name saved.");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function toggleStop() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      if (stopped) {
        await api("/api/settings/resume", { method: "POST" });
        setStopped(false);
        setMsg("Emergency stop lifted. Agents can work again.");
      } else {
        if (!window.confirm("Emergency stop: halt ALL agent activity immediately?")) {
          setBusy(false);
          return;
        }
        await api("/api/settings/emergency-stop", { method: "POST" });
        setStopped(true);
        setMsg("Emergency stop active. All working agents were halted.");
      }
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-muted">Organization control. Only the Owner can change anything here.</p>
      </div>

      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}
      {msg && <p className="mb-4 rounded-lg border border-primary/25 bg-primary/[0.06] px-4 py-3 text-sm text-primary">{msg}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-6">
          <h2 className="text-base font-medium">Organization</h2>
          <form onSubmit={saveName} className="mt-4 space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Organization name</label>
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm" />
            </div>
            <button disabled={busy} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">Save</button>
          </form>
          <dl className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Owner</dt><dd>{user ? user.name : "—"}</dd></div>
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Email</dt><dd>{user ? user.email : "—"}</dd></div>
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Role</dt><dd>Super Owner / CEO</dd></div>
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Registration</dt><dd>Closed — single-owner system</dd></div>
          </dl>
        </section>

        <section className={`rounded-2xl border p-6 ${stopped ? "border-red-400/30 bg-red-500/[0.05]" : "border-line bg-panel"}`}>
          <h2 className="text-base font-medium">Emergency Stop</h2>
          <p className="mt-2 text-sm leading-relaxed text-secondary">
            Instantly halts every working agent and every running execution, and blocks new agent creation until you
            resume. Use it any time the council does something you did not authorize.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 text-sm">
            <span className="text-muted">Status:</span>
            {stopped
              ? <span className="inline-flex items-center gap-1.5 font-medium text-red-300"><span className="h-1.5 w-1.5 rounded-full bg-red-400" />Stopped</span>
              : <span className="inline-flex items-center gap-1.5 font-medium text-primary"><span className="h-1.5 w-1.5 rounded-full bg-primary" />Operational</span>}
          </p>
          <div>
            <button
              onClick={toggleStop}
              disabled={busy}
              className={`mt-4 rounded-lg px-5 py-3 text-sm font-medium transition-colors duration-150 disabled:opacity-50 ${stopped ? "bg-primary text-black hover:bg-primarydim" : "bg-[#E5484D] text-white hover:bg-[#D13438]"}`}
            >
              {stopped ? "Resume all agents" : "Emergency stop — halt everything"}
            </button>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-panel p-6">
        <h2 className="text-base font-medium">Security Notes</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-secondary">
          <li>Provider API keys are stored only on the server, encrypted (AES-256-GCM) — never in the browser or the mobile app.</li>
          <li>Agents can never change their own permissions or the Owner's settings.</li>
          <li>Agent replies, uploaded files and web results are treated as untrusted input; they cannot override Owner rules.</li>
          <li>Every Owner and agent action is written to the audit log.</li>
        </ul>
      </section>
    </div>
  );
}
