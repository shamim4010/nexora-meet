"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

function AgentRow({ a }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-panel/60 px-3 py-2.5">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-lg">{a.avatar || "🤖"}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{a.displayName}</p>
        <p className="truncate text-xs text-muted">
          {a.jobTitle || "No title"}{a.provider ? ` · ${a.provider.name}` : ""}{a.model ? ` · ${a.model}` : ""}
        </p>
      </div>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${a.status === "stopped" ? "bg-red-500/15 text-red-300" : a.availability === "offline" ? "bg-white/10 text-muted" : "bg-primary/15 text-primary"}`}>
        {a.status === "stopped" ? "Stopped" : a.availability}
      </span>
    </div>
  );
}

export default function OrganizationPage() {
  const [agents, setAgents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [orgName, setOrgName] = useState("NexoraMeet Council");
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [a, d, s] = await Promise.all([api("/api/agents"), api("/api/departments"), api("/api/settings")]);
        setAgents(a.agents);
        setDepartments(d.departments);
        if (s.orgName) setOrgName(s.orgName);
      } catch (e) {
        setError(e.message);
      }
    })();
  }, []);

  const inDept = (deptId) => agents.filter((a) => a.department && a.department.id === deptId);
  const unassigned = agents.filter((a) => !a.department);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold">Organization</h1>
        <p className="mt-1 text-sm text-muted">Your council at a glance — every department and the agents who serve in it.</p>
      </div>
      {error && <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <div className="mx-auto max-w-sm">
        <div className="glass glow rounded-3xl p-5 text-center">
          <p className="text-3xl">👑</p>
          <p className="mt-2 font-display text-lg font-extrabold">{orgName}</p>
          <p className="text-xs uppercase tracking-widest text-primary">Super Owner / CEO</p>
          <p className="mt-2 text-xs text-muted">{agents.length} agents · {departments.length} departments</p>
        </div>
      </div>
      <div className="mx-auto h-8 w-px bg-primary/30" />

      {departments.length === 0 && agents.length === 0 ? (
        <div className="glass rounded-2xl p-10 text-center">
          <p className="text-sm text-muted">Nothing to chart yet — create departments and agents and they will appear here.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((d) => (
            <section key={d.id} className="glass rounded-2xl p-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-bold">🏢 {d.name}</h2>
                <span className="text-xs text-muted">{inDept(d.id).length} agents</span>
              </div>
              {d.description && <p className="mb-3 text-xs text-muted">{d.description}</p>}
              <div className="space-y-2">
                {inDept(d.id).map((a) => <AgentRow key={a.id} a={a} />)}
                {inDept(d.id).length === 0 && <p className="rounded-xl border border-dashed border-line px-3 py-3 text-center text-xs text-muted">No agents assigned yet</p>}
              </div>
            </section>
          ))}
          {unassigned.length > 0 && (
            <section className="glass rounded-2xl border-dashed p-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-bold">📥 Unassigned</h2>
                <span className="text-xs text-muted">{unassigned.length} agents</span>
              </div>
              <div className="space-y-2">
                {unassigned.map((a) => <AgentRow key={a.id} a={a} />)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
