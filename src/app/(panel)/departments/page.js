"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const d = await api("/api/departments");
      setDepartments(d.departments);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/departments", { method: "POST", body: JSON.stringify({ name, description: description || null }) });
      setName("");
      setDescription("");
      await load();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function remove(d) {
    if (!window.confirm(`Delete department "${d.name}"? Agents in it will become unassigned.`)) return;
    try {
      await api("/api/departments/" + d.id, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  const field = "w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm";

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Departments</h1>
        <p className="mt-1 text-sm text-muted">Organize your agents into teams with clear ownership.</p>
      </div>

      <form onSubmit={create} className="glass mb-6 rounded-2xl p-5">
        <h2 className="font-display text-base font-bold">New Department</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={field} placeholder="Department name" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={field} placeholder="What this department is responsible for" />
          <button disabled={busy} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-50">{busy ? "Adding…" : "Add"}</button>
        </div>
        {error && <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}
      </form>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {departments.map((d) => (
          <article key={d.id} className="glass rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-base font-bold">{d.name}</h2>
              <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary">{d.agentCount} agents</span>
            </div>
            <p className="mt-2 min-h-10 text-sm text-muted">{d.description || "No description yet."}</p>
            <button onClick={() => remove(d)} className="mt-3 rounded-xl border border-line px-3 py-1.5 text-xs text-red-300 hover:border-red-400/40">Delete department</button>
          </article>
        ))}
      </div>
    </div>
  );
}
