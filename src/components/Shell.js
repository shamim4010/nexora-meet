"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/store";
import { api } from "@/lib/api";

const NAV = [
  { href: "/dashboard", icon: "📊", label: "Dashboard" },
  { href: "/members", icon: "🤖", label: "AI Members" },
  { href: "/departments", icon: "🏢", label: "Departments" },
  { href: "/organization", icon: "🌐", label: "Organization" },
  { href: "/meetings", icon: "🏛️", label: "Meeting Rooms" },
  { href: "/tasks", icon: "✅", label: "Tasks & Projects" },
  { href: "/memory", icon: "🧠", label: "Memory & Knowledge" },
  { href: "/integrations", icon: "🔌", label: "Integrations" },
  { href: "/analytics", icon: "📈", label: "Analytics & Usage" },
  { href: "/settings", icon: "⚙️", label: "Settings" },
];

export default function Shell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready, bootstrap, logout } = useAuth();
  const [orgName, setOrgName] = useState("NexoraMeet Council");
  const [stopped, setStopped] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  useEffect(() => {
    if (user) {
      api("/api/settings")
        .then((s) => {
          setOrgName(s.orgName);
          setStopped(s.emergencyStop);
        })
        .catch(() => {});
    }
  }, [user, pathname]);

  if (!ready) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted">Loading your council…</div>;
  }
  if (!user) return null;

  return (
    <div className="flex min-h-screen">
      <aside className={`${menuOpen ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-panel transition-transform lg:static lg:translate-x-0`}>
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/15 text-xl">⬡</div>
          <div className="min-w-0">
            <p className="truncate font-display text-base font-bold leading-tight">{orgName}</p>
            <p className="text-[11px] tracking-wide text-muted">NEXORAMEET</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? "bg-primary/15 text-primary" : "text-ink/80 hover:bg-white/5 hover:text-ink"
                }`}
              >
                <span>{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary/20 text-sm">👑</div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="text-[11px] text-muted">SUPER OWNER / CEO</p>
            </div>
          </div>
          <button
            onClick={() => { logout(); router.replace("/login"); }}
            className="w-full rounded-xl border border-line py-2 text-sm font-medium text-muted transition hover:border-red-400/40 hover:text-red-300"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-base/80 px-4 py-3 backdrop-blur lg:px-8">
          <button className="rounded-lg border border-line px-2.5 py-1.5 lg:hidden" onClick={() => setMenuOpen((v) => !v)}>☰</button>
          {stopped ? (
            <p className="rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300">
              ⛔ EMERGENCY STOP ACTIVE — all agents halted
            </p>
          ) : (
            <p className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              ● Council operational
            </p>
          )}
          <div className="ml-auto text-xs text-muted">Owner: {user.email}</div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
