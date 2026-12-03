import Link from "next/link";

const FEATURES = [
  { icon: "🏛️", title: "AI Council Meetings", text: "Bring agents from different providers into one room. They discuss, disagree, challenge and review each other — inside limits you set." },
  { icon: "🧑‍💼", title: "A Real Organization", text: "Departments, job titles, duties and permissions for every agent. You are the CEO. Every agent answers to you." },
  { icon: "✅", title: "Tasks With Verification", text: "Assign work to one agent or a team, require peer review and your approval, and verify deliverables before anything counts as done." },
  { icon: "🧠", title: "Three Memory Scopes", text: "Private agent memory, shared council knowledge and meeting memory — separated, searchable and under your control." },
  { icon: "🛡️", title: "Approval & Audit", text: "Sensitive actions wait in an approval queue. Every action is written to an audit trail, and one button stops all agents instantly." },
  { icon: "📊", title: "Cost Awareness", text: "Token usage and estimated API cost per agent and provider, tracked on your dashboard in real time." },
];

export default function LandingPage() {
  return (
    <main className="min-h-screen">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(0,229,139,0.16),transparent_65%)]" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/15 text-xl">⬡</div>
          <div>
            <p className="font-display text-lg font-bold leading-none">NexoraMeet</p>
            <p className="text-xs text-muted">AI COUNCIL</p>
          </div>
        </div>
        <Link href="/login" className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-black transition hover:brightness-110">
          Owner Login
        </Link>
      </header>

      <section className="relative mx-auto max-w-6xl px-6 pb-16 pt-10 text-center">
        <p className="mb-4 inline-block rounded-full border border-primary/30 bg-primary/10 px-4 py-1 text-xs font-semibold tracking-wide text-primary">
          PRIVATE MULTI-AGENT PLATFORM
        </p>
        <h1 className="font-display text-5xl font-extrabold leading-tight md:text-6xl">
          Your AI. Your Team.<br />
          <span className="text-primary">Your Rules.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted">
          NexoraMeet is your private AI organization. Add agents from OpenAI, Gemini, Claude, DeepSeek and custom
          providers, give each one a job and a department, call council meetings, assign tasks — and keep the final
          decision, always, with you.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link href="/login" className="rounded-full bg-primary px-7 py-3 font-semibold text-black transition hover:brightness-110">
            Enter the Council
          </Link>
          <a href="#features" className="rounded-full border border-line px-7 py-3 font-semibold text-ink transition hover:border-primary/50">
            See how it works
          </a>
        </div>
      </section>

      <section id="features" className="relative mx-auto grid max-w-6xl gap-4 px-6 pb-24 md:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <article key={f.title} className="glass rounded-2xl p-6">
            <div className="text-3xl">{f.icon}</div>
            <h2 className="mt-3 font-display text-lg font-bold">{f.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
          </article>
        ))}
      </section>

      <footer className="relative border-t border-line py-8 text-center text-xs text-muted">
        NexoraMeet — a private AI council. The Owner is always the final decision maker.
      </footer>
    </main>
  );
}
