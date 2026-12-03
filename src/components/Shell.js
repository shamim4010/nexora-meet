"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity, Bot, Brain, Building2, Hexagon, Landmark, LayoutDashboard,
  ListChecks, LogOut, Menu, Network, Plug, Settings,
} from "lucide-react";
import { useAuth } from "@/lib/store";
import { api } from "@/lib/api";

const NAV = [
  { href: "/dashboard", Icon: LayoutDashboard, label: "Dashboard" },
  { href: "/members", Icon: Bot, label: "AI Members" },
  { href: "/departments", Icon: Building2, label: "Departments" },
  { href: "/organization", Icon: Network, label: "Organization" },
  { href: "/meetings", Icon: Landmark, label: "Meeting Rooms" },
  { href: "/tasks", Icon: ListChecks, label: "Tasks & Projects" },
  { href: "/memory", Icon: Brain, label: "Memory & Knowledge" },
  { href: "/integrations", Icon: Plug, label: "Integrations" },
  { href: "/analytics", Icon: Activity, label: "Analytics & Usage" },
  { href: "/settings", Icon: Settings, label: "Settings" },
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
      <aside className={`${menuOpen ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-deep transition-transform duration-200 lg:static lg:translate-x-0`}>
        <div className="flex items-center gap-3 px-5 py-5">
          <Hexagon size={22} strokeWidth={1.5} className="shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-semibold leading-tight">{orgName}</p>
            <p className="text-xs text-muted">NexoraMeet</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {NAV.map(({ href, Icon, label }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors duration-150 ${
                  active ? "bg-surface font-medium text-ink" : "text-secondary hover:bg-surface/60 hover:text-ink"
                }`}
              >
                <span className="grid w-5 shrink-0 place-items-center">
                  <Icon size={18} strokeWidth={1.5} className={active ? "text-primary" : "text-muted"} />
                </span>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-sm font-medium text-secondary">
              {(user.name || "?").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="text-xs text-muted">Super Owner / CEO</p>
            </div>
          </div>
          <button
            onClick={() => { logout(); router.replace("/login"); }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-line py-2 text-sm font-medium text-secondary transition-colors duration-150 hover:bg-surface hover:text-ink"
          >
            <LogOut size={16} strokeWidth={1.5} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-base px-4 lg:px-8">
          <button className="rounded-lg border border-line p-2 text-secondary transition-colors duration-150 hover:bg-surface hover:text-ink lg:hidden" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle menu">
            <Menu size={18} strokeWidth={1.5} />
          </button>
          {stopped ? (
            <p className="inline-flex items-center gap-2 rounded-lg border border-red-400/30 bg-red-500/[0.07] px-3 py-1.5 text-xs font-medium text-red-200">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
              Emergency stop active — all agents halted
            </p>
          ) : (
            <p className="inline-flex items-center gap-2 text-xs font-medium text-secondary">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              Council operational
            </p>
          )}
          <div className="ml-auto font-mono text-xs text-muted">Owner: {user.email}</div>
        </header>
        <main className="mx-auto w-full max-w-content flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
