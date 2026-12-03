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
        <h1 className="font-display text-3xl font-extrabold">Settings</h1>
        <p className="mt-1 text-sm text-muted">Organization control. Only the Owner can change anything here.</p>
      </div>

      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      {msg && <p className="mb-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">{msg}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass rounded-2xl p-6">
          <h2 className="font-display text-base font-bold">Organization</h2>
          <form onSubmit={saveName} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-wide text-muted">ORGANIZATION NAME</label>
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm" />
            </div>
            <button disabled={busy} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-50">Save</button>
          </form>
          <dl className="mt-6 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Owner</dt><dd>{user ? user.name : "—"}</dd></div>
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Email</dt><dd>{user ? user.email : "—"}</dd></div>
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Role</dt><dd>SUPER OWNER / CEO</dd></div>
            <div className="flex gap-2"><dt className="w-28 shrink-0 text-muted">Registration</dt><dd>Closed — single-owner system</dd></div>
          </dl>
        </section>

        <section className={`rounded-2xl border p-6 ${stopped ? "border-red-500/40 bg-red-500/5" : "border-line bg-panel"}`}>
          <h2 className="font-display text-base font-bold">Emergency Stop</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Instantly halts every working agent and every running execution, and blocks new agent creation until you
            resume. Use it any time the council does something you did not authorize.
          </p>
          <p className="mt-4 text-sm">
            Status:{" "}
            {stopped ? <span className="font-semibold text-red-300">⛔ STOPPED</span> : <span className="font-semibold text-primary">● Operational</span>}
          </p>
          <button
            onClick={toggleStop}
            disabled={busy}
            className={`mt-4 rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-50 ${stopped ? "bg-primary text-black hover:brightness-110" : "bg-red-500 text-white hover:brightness-110"}`}
          >
            {stopped ? "Resume all agents" : "⛔ Emergency stop — halt everything"}
          </button>
        </section>
      </div>

      <section className="glass mt-4 rounded-2xl p-6">
        <h2 className="font-display text-base font-bold">Security Notes</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Provider API keys are stored only on the server, encrypted (AES-256-GCM) — never in the browser or the mobile app.</li>
          <li>Agents can never change their own permissions or the Owner's settings.</li>
          <li>Agent replies, uploaded files and web results are treated as untrusted input; they cannot override Owner rules.</li>
          <li>Every Owner and agent action is written to the audit log.</li>
        </ul>
      </section>
    </div>
  );
}
