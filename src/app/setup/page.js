"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Crown } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";

export default function SetupPage() {
  const router = useRouter();
  const setSession = useAuth((s) => s.setSession);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api("/api/auth/state")
      .then((s) => {
        if (s.ownerExists) router.replace("/login");
        else setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { token, user } = await api("/api/auth/setup", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      setSession(token, user);
      router.replace("/dashboard");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-surface text-primary">
            <Crown size={24} strokeWidth={1.5} />
          </div>
          <h1 className="font-display text-2xl font-semibold">Create the Owner Account</h1>
          <p className="mt-1 text-sm text-muted">
            First run setup. This account becomes the Super Owner / CEO of the council. After this, registration closes permanently.
          </p>
        </div>
        {checking ? (
          <p className="text-center text-sm text-muted">Checking council status…</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Your name</label>
              <input
                required value={name} onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm" placeholder="Owner name"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Email</label>
              <input
                type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm" placeholder="owner@example.com"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted">Password (8+ characters)</label>
              <input
                type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm" placeholder="••••••••"
              />
            </div>
            {error && <p className="rounded-lg border border-red-400/25 bg-red-500/[0.07] px-4 py-2.5 text-sm text-red-200">{error}</p>}
            <button disabled={busy} className="w-full rounded-lg bg-primary py-3 font-medium text-black transition-colors duration-150 hover:bg-primarydim disabled:opacity-50">
              {busy ? "Creating…" : "Create Owner & Enter"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
