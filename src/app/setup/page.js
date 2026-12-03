"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
      <div className="glass glow w-full max-w-md rounded-3xl p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-2xl">👑</div>
          <h1 className="font-display text-2xl font-bold">Create the Owner Account</h1>
          <p className="mt-1 text-sm text-muted">
            First run setup. This account becomes the SUPER OWNER / CEO of the council. After this, registration closes permanently.
          </p>
        </div>
        {checking ? (
          <p className="text-center text-sm text-muted">Checking council status…</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">YOUR NAME</label>
              <input
                required value={name} onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-line bg-panel px-4 py-3 text-sm" placeholder="Owner name"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">EMAIL</label>
              <input
                type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-line bg-panel px-4 py-3 text-sm" placeholder="owner@example.com"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">PASSWORD (8+ CHARACTERS)</label>
              <input
                type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-line bg-panel px-4 py-3 text-sm" placeholder="••••••••"
              />
            </div>
            {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">{error}</p>}
            <button disabled={busy} className="w-full rounded-xl bg-primary py-3 font-semibold text-black transition hover:brightness-110 disabled:opacity-50">
              {busy ? "Creating…" : "Create Owner & Enter"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
