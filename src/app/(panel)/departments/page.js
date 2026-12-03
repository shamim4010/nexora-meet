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

  const field = "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm";

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold">Departments</h1>
        <p className="mt-1 text-sm text-muted">Organize your agents into teams with clear ownership</p>
      </div>

      <form onSubmit={create} className="mb-6 rounded-2xl border border-line bg-panel p-5">
        <h2 className="text-base font-medium">New Department</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={field} placeholder="Department name" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={field} placeholder="What this department is responsible for" />
          <button disabled={busy} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">{busy ? "Adding…" : "Add"}</button>
        </div>
        {error && <p className="mt-3 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-2.5 text-sm text-red-200">{error}</p>}
      </form>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {departments.map((d) => (
          <article key={d.id} className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-medium">{d.name}</h2>
              <span className="font-mono text-xs tabular-nums text-muted">{d.agentCount} agents</span>
            </div>
            <p className="mt-2 min-h-10 text-sm text-secondary">{d.description || "No description yet"}</p>
            <button onClick={() => remove(d)} className="mt-3 rounded-lg border border-line px-3 py-1.5 text-xs text-red-300 transition-colors duration-150 hover:border-red-400/40 hover:bg-red-500/[0.06]">Delete department</button>
          </article>
        ))}
      </div>
    </div>
  );
}
