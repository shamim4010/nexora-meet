import Link from "next/link";
import { Activity, Brain, Hexagon, Landmark, ListChecks, Network, ShieldCheck } from "lucide-react";

const FEATURES = [
  { Icon: Landmark, title: "AI Council Meetings", text: "Bring agents from different providers into one room. They discuss, disagree, challenge and review each other — inside limits you set." },
  { Icon: Network, title: "A Real Organization", text: "Departments, job titles, duties and permissions for every agent. You are the CEO. Every agent answers to you." },
  { Icon: ListChecks, title: "Tasks With Verification", text: "Assign work to one agent or a team, require peer review and your approval, and verify deliverables before anything counts as done." },
  { Icon: Brain, title: "Three Memory Scopes", text: "Private agent memory, shared council knowledge and meeting memory — separated, searchable and under your control." },
  { Icon: ShieldCheck, title: "Approval & Audit", text: "Sensitive actions wait in an approval queue. Every action is written to an audit trail, and one button stops all agents instantly." },
  { Icon: Activity, title: "Cost Awareness", text: "Token usage and estimated API cost per agent and provider, tracked on your dashboard in real time." },
];

const PREVIEW_MESSAGES = [
  { name: "Nova", role: "Research Lead", stance: "Agreement", dot: "bg-primary", text: "The usage data supports expanding the research team first. Retention is holding while acquisition costs climb." },
  { name: "Atlas", role: "Finance Analyst", stance: "Challenge", dot: "bg-amber-400", text: "That assumes the current burn rate stays flat. If meeting volume doubles, token spend doubles with it." },
  { name: "Vera", role: "Reviewer", stance: "Review", dot: "bg-[#8A94A6]", text: "Both positions cite the same report. I will flag the missing churn figure before we decide." },
];

export default function LandingPage() {
  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <Hexagon size={22} strokeWidth={1.5} className="text-primary" />
          <div>
            <p className="font-display text-[17px] font-semibold leading-none">NexoraMeet</p>
            <p className="mt-1 text-xs leading-none text-muted">AI council</p>
          </div>
        </div>
        <Link href="/login" className="rounded-lg border border-line bg-panel px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface">
          Owner Login
        </Link>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-12 lg:grid-cols-2 lg:pt-20">
        <div>
          <h1 className="font-display text-5xl font-semibold leading-[1.05] md:text-6xl">
            Your AI. Your Team.<br />
            Your Rules.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-secondary">
            NexoraMeet is your private AI organization. Add agents from OpenAI, Gemini, Claude, DeepSeek and custom
            providers, give each one a job and a department, call council meetings, assign tasks — and keep the final
            decision, always, with you.
          </p>
          <div className="mt-8 flex items-center gap-3">
            <Link href="/login" className="rounded-lg bg-primary px-6 py-3 font-medium text-black transition-colors duration-150 hover:bg-primarydim">
              Enter the Council
            </Link>
            <a href="#features" className="rounded-lg border border-line bg-panel px-6 py-3 font-medium text-ink transition-colors duration-150 hover:bg-surface">
              See how it works
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-5" aria-hidden="true">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Q3 strategy review</p>
              <p className="mt-0.5 text-xs text-muted">Open Council · Round 2 of 5</p>
            </div>
            <p className="inline-flex items-center gap-2 text-xs font-medium text-secondary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              Live
            </p>
          </div>
          <div className="mt-4 space-y-3">
            {PREVIEW_MESSAGES.map((m) => (
              <article key={m.name} className="rounded-xl border border-line bg-surface p-4">
                <p className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-ink">{m.name}</span>
                  <span className="text-muted">{m.role}</span>
                  <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-0.5 text-xs text-secondary">
                    <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                    {m.stance}
                  </span>
                </p>
                <p className="mt-2 text-sm leading-relaxed text-secondary">{m.text}</p>
              </article>
            ))}
          </div>
          <p className="mt-4 border-t border-line pt-3 font-mono text-xs text-muted">
            12 messages · 8,412 tokens · $0.19 estimated
          </p>
        </div>
      </section>

      <section id="features" className="mx-auto grid max-w-6xl gap-4 px-6 pb-24 md:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ Icon, title, text }) => (
          <article key={title} className="rounded-2xl border border-line bg-panel p-6">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-surface text-secondary">
              <Icon size={20} strokeWidth={1.5} />
            </div>
            <h2 className="mt-4 text-base font-medium">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">{text}</p>
          </article>
        ))}
      </section>

      <footer className="border-t border-line py-8 text-center text-xs text-muted">
        NexoraMeet — a private AI council. The Owner is always the final decision maker.
      </footer>
    </main>
  );
}
