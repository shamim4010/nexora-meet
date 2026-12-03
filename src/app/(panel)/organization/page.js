"use client";

import { useEffect, useState } from "react";
import { Building2, Crown, Inbox } from "lucide-react";
import { api } from "@/lib/api";

function AgentRow({ a }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-panel text-lg">{a.avatar || "🤖"}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{a.displayName}</p>
        <p className="truncate text-xs text-muted">
          {a.jobTitle || "No title"}{a.provider ? ` · ${a.provider.name}` : ""}{a.model ? ` · ${a.model}` : ""}
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-secondary">
        <span className={`h-1.5 w-1.5 rounded-full ${a.status === "stopped" ? "bg-red-400" : a.availability === "offline" ? "bg-muted" : "bg-primary"}`} />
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
        <h1 className="font-display text-3xl font-semibold">Organization</h1>
        <p className="mt-1 text-sm text-muted">Your council at a glance — every department and the agents who serve in it</p>
      </div>
      {error && <p className="mb-4 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="mx-auto max-w-sm">
        <div className="rounded-2xl border border-line bg-panel p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-surface text-primary">
            <Crown size={24} strokeWidth={1.5} />
          </div>
          <p className="mt-3 font-display text-lg font-semibold">{orgName}</p>
          <p className="mt-0.5 text-xs font-medium text-secondary">Super Owner / CEO</p>
          <p className="mt-2 font-mono text-xs tabular-nums text-muted">{agents.length} agents · {departments.length} departments</p>
        </div>
      </div>
      <div className="mx-auto h-8 w-px bg-line" />

      {departments.length === 0 && agents.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel p-10 text-center">
          <p className="text-sm text-muted">Nothing to chart yet — create departments and agents and they will appear here.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((d) => (
            <section key={d.id} className="rounded-2xl border border-line bg-panel p-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-medium">
                  <Building2 size={16} strokeWidth={1.5} className="text-muted" />
                  {d.name}
                </h2>
                <span className="font-mono text-xs tabular-nums text-muted">{inDept(d.id).length} agents</span>
              </div>
              {d.description && <p className="mb-3 text-xs text-muted">{d.description}</p>}
              <div className="space-y-2">
                {inDept(d.id).map((a) => <AgentRow key={a.id} a={a} />)}
                {inDept(d.id).length === 0 && <p className="rounded-lg border border-dashed border-line px-3 py-3 text-center text-xs text-muted">No agents assigned yet</p>}
              </div>
            </section>
          ))}
          {unassigned.length > 0 && (
            <section className="rounded-2xl border border-dashed border-line bg-panel p-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-medium">
                  <Inbox size={16} strokeWidth={1.5} className="text-muted" />
                  Unassigned
                </h2>
                <span className="font-mono text-xs tabular-nums text-muted">{unassigned.length} agents</span>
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
