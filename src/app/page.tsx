import { ChevronsUp, CircleCheck, ExternalLink, KeyRound } from "lucide-react";
import Link from "next/link";
import { LandingEffects } from "@/components/landing/LandingEffects";
import { MobileNav } from "@/components/landing/MobileNav";
import { RaceSchematic } from "@/components/landing/RaceSchematic";
import { describeEscalation } from "@/lib/escalation";
import { getFireworksConfig } from "@/lib/fireworks";
import { DEFAULT_LANE_MODELS, LANE_SPECS, laneModelLabel } from "@/lib/lanes";
import { ANTHROPIC_API_KEYS_URL, FIREWORKS_API_KEYS_URL, FIREWORKS_MODELS_URL } from "@/lib/links";
import { SCENARIOS } from "@/lib/scenarios";

// Key-status chip reflects .env.local at request time.
export const dynamic = "force-dynamic";

const WRAP = "mx-auto w-full max-w-[calc(50%+36rem)] px-5";

const DIFFICULTY = {
  hard: "border-slate-500/50 text-slate-300",
  gnarly: "border-closed/50 text-closed",
  brutal: "border-fail/50 text-fail",
} as const;

// Measured with `npm run race:live` on 2026-12-18 (see README). Shown as measured, not guarantees.
const MEASURED = [
  { bug: "Token-bucket rate limiter", baseline: "1/6", lanes: "5/5", ttgp: "1.29 s", tps: "2,472", speedup: "3.2×" },
  { bug: "Multi-currency ledger", baseline: "0/5", lanes: "5/5", ttgp: "3.36 s", tps: "3,276", speedup: "3.7×" },
  { bug: "TTL + LRU cache", baseline: "1/5", lanes: "5/5", ttgp: "1.88 s", tps: "2,389", speedup: "2.5×" },
  { bug: "DAG scheduler", baseline: "2/5", lanes: "5/5", ttgp: "1.47 s", tps: "4,135", speedup: "4.4×" },
];

function LaunchButton({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <Link
      href="/app"
      className={`inline-flex items-center justify-center rounded-md bg-fast font-semibold text-ink transition-colors hover:bg-cyan-300 ${
        size === "lg" ? "h-12 w-full px-6 text-base sm:w-auto" : "h-9 px-4 text-sm"
      }`}
    >
      Launch App
    </Link>
  );
}

function KeyLink({ href, children, size = "md" }: { href: string; children: React.ReactNode; size?: "md" | "lg" }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-md border border-edge-strong bg-panel font-medium text-slate-200 transition-colors hover:border-fast/50 hover:text-white ${
        size === "lg" ? "h-12 w-full px-5 text-base sm:w-auto" : "h-9 px-3.5 text-sm"
      }`}
    >
      <KeyRound className="size-4 text-fast" />
      {children}
      <ExternalLink className="size-3.5 text-slate-500" />
    </a>
  );
}

function SectionLabel({ index, children }: { index: string; children: React.ReactNode }) {
  return (
    <p data-secno className="flex items-center gap-3 font-mono text-[11px] tracking-[0.18em] text-slate-500 uppercase">
      <span className="text-fast">{index}</span>
      <span className="sec-line h-px w-8 bg-edge-strong" />
      {children}
    </p>
  );
}

function SectionHeading({ index, title, accent, children }: { index: string; title: React.ReactNode; accent?: string; children?: React.ReactNode }) {
  return (
    <div data-reveal className="mb-10 max-w-2xl">
      <SectionLabel index={index}>{accent ?? "section"}</SectionLabel>
      <h2 data-words className="mt-4 text-3xl leading-[1.08] font-semibold tracking-tight text-slate-50 sm:text-4xl">{title}</h2>
      {children && <p className="mt-4 text-[15px] leading-relaxed text-slate-400">{children}</p>}
    </div>
  );
}

export default function Landing() {
  const fw = getFireworksConfig();
  const escalation = describeEscalation();
  const testCount = (code: string) => (code.match(/^test\(/gm) ?? []).length;
  const modelCount = new Set(Object.values(DEFAULT_LANE_MODELS)).size;

  const steps = [
    {
      title: "Capture the real failure",
      body: "Tachyon runs your failing test suite once in the sandbox and records the exact assertion output.",
    },
    {
      title: "Race 5 hypotheses",
      body: `Five lanes stream fixes in parallel. Each pairs a different debugging strategy with one of ${modelCount} Fireworks ultra-fast open-weight models.`,
    },
    {
      title: "Verify by execution",
      body: "Every candidate runs against the real tests in an isolated sandbox. The first patch that passes is the winner, and the lanes still writing can be stopped.",
    },
    {
      title: "Escalate if all fail",
      body: "All 5 failed diffs and their real traces go to a closed frontier model (or the Fireworks Kimi fallback). Its patch is verified in the sandbox too.",
    },
  ];

  const features = [
    { title: "Stop on first green", body: "The moment one patch passes, lanes still writing are cancelled. The panel shows the lanes stopped and the tokens saved (est.)." },
    { title: "Flake check ×3", body: "Apply runs the patched file in three fresh sandboxes and reports 3/3, so a lucky pass is never mistaken for a fix." },
    { title: "Cost meter (est.)", body: "Provider token counts priced at Fireworks list prices, next to the same tokens on one frontier-model run." },
    { title: "Race report", body: "One click downloads a Markdown report: baseline output, every lane's model, timings, test result and diff." },
    { title: "Shareable replay", body: "The whole race is compressed into a /replay link. Nothing is uploaded; anyone can watch it event by event." },
    { title: "Patch duel", body: "Pit any two lanes' patches against the same tests in fresh sandboxes, side by side." },
    { title: "Race history", body: "Finished races stay in your browser with a time-to-first-green trend line." },
    { title: "Rate limits", body: "Per-visitor limits on races and sandbox runs, so a public link cannot drain your Fireworks credits." },
  ];

  const guarantees = [
    "Every PASS / FAIL badge is a real node:test run, never a model's opinion",
    "A fresh temp directory per run, with only solution.ts and solution.test.ts written",
    "Spawned with shell: false and a minimal environment, so API keys never reach candidate code",
    "Hard 8-second limit: the whole process group is SIGKILLed",
    "Sandbox directory removed in finally, every time",
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-40 border-b border-edge bg-ink/85 backdrop-blur">
        <nav className={`${WRAP} flex items-center gap-6 py-3`}>
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md border border-fast/50 bg-fast/10">
              <svg viewBox="0 0 24 24" className="size-4 text-fast" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                <path d="M3 12h6M2 7h9M4 17h7" strokeLinecap="round" />
                <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="font-mono text-sm font-bold tracking-[0.2em] text-slate-100">TACHYON</span>
          </Link>
          <div className="ml-auto hidden items-center gap-6 font-mono text-[11px] tracking-[0.14em] text-slate-400 uppercase md:flex">
            <a href="#how" className="nav-link hover:text-slate-100">How it works</a>
            <a href="#measured" className="nav-link hover:text-slate-100">Measured</a>
            <a href="#features" className="nav-link hover:text-slate-100">Features</a>
            <a href="#lanes" className="nav-link hover:text-slate-100">Lanes</a>
            <a href="#scenarios" className="nav-link hover:text-slate-100">Bugs</a>
            <a href="#setup" className="nav-link hover:text-slate-100">Setup</a>
          </div>
          <MobileNav
            links={[
              { href: "#how", label: "How it works" },
              { href: "#measured", label: "Measured" },
              { href: "#features", label: "Features" },
              { href: "#lanes", label: "The five lanes" },
              { href: "#scenarios", label: "Bugs to try" },
              { href: "#setup", label: "Setup" },
            ]}
            apiKeysUrl={FIREWORKS_API_KEYS_URL}
            githubUrl="https://github.com/mrnetwork0001/tachyon"
          />
        </nav>
      </header>

      <main>
        {/* ── Hero ── */}
        <section
          className="border-b border-edge"
          style={{
            backgroundImage: "radial-gradient(rgba(148,163,184,0.09) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        >
          <div className={`${WRAP} grid items-center gap-12 pt-16 pb-14 lg:grid-cols-[1.15fr_1fr] lg:pt-20`}>
            <div data-reveal>
              <span className="sr-only" />
              <p className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.16em] text-slate-500 uppercase">
                <span className="size-1.5 rounded-full bg-fast" />
                Fireworks Ultra-fast Buildathon · Indie track · open weights
              </p>
              <h1 data-words className="mt-6 text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.03em] text-slate-50 sm:text-6xl lg:text-[4.1rem]">
                Five patches race.
                <br />
                The first <em className="font-serif font-normal tracking-normal text-fast italic">green</em>
                <br />
                one wins.
              </h1>
              <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-slate-400">
                Tachyon takes failing code and its failing tests, and races five speculative fixes on Fireworks ultra-fast
                open models. Each fix runs against the real test suite in an isolated sandbox, and the first verified
                green patch is ready to apply in one click. If all five fail, a closed frontier model takes over.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <LaunchButton size="lg" />
                <KeyLink href={FIREWORKS_API_KEYS_URL} size="lg">
                  Get a Fireworks API key
                </KeyLink>
              </div>
              <p className="mt-5 flex flex-wrap items-center gap-2 font-mono text-xs">
                {fw.configured ? (
                  <>
                    <CircleCheck className="size-3.5 text-pass" />
                    <span className="text-pass">Fireworks key detected</span>
                    <span className="text-slate-500">
                      · {LANE_SPECS.length} lanes on {modelCount} models · ready to race
                    </span>
                  </>
                ) : (
                  <>
                    <span className="size-1.5 rounded-full bg-closed" />
                    <span className="text-closed">No FIREWORKS_API_KEY yet</span>
                    <a href="#setup" className="text-slate-500 underline decoration-dotted underline-offset-4 hover:text-slate-300">
                      2-minute setup ↓
                    </a>
                  </>
                )}
              </p>
            </div>
            <div data-reveal>
              <div className="memo-float">
                <RaceSchematic />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Illustrative replay. Open the app and press <span className="font-mono text-slate-400">Run race</span>: every badge
                there comes from a real <span className="font-mono text-slate-400">node:test</span> run in the sandbox.
              </p>
            </div>
          </div>

          {/* Measured strip */}
          <div className={`${WRAP} border-t border-edge`}>
            <dl data-stagger className="grid grid-cols-2 md:grid-cols-4">
              {[
                { k: "Fastest verified fix", v: "1.29 s", n: "measured" },
                { k: "Lanes that passed", v: "20 / 20", n: "measured, 4 bugs" },
                { k: "Peak aggregate speed", v: "4,135 tok/s", n: "measured across lanes" },
                { k: "Strategies × models", v: "5 × 4", n: "open weights" },
              ].map((s) => (
                <div key={s.k} data-reveal data-count className="border-edge px-1 py-5 md:border-l md:px-5 md:first:border-l-0 md:first:pl-0">
                  <dt className="font-mono text-[10.5px] tracking-[0.14em] text-slate-500 uppercase">{s.k}</dt>
                  <dd className="mt-1.5 font-mono text-2xl font-medium tracking-tight text-slate-50 tabular">{s.v}</dd>
                  <dd className="mt-1 text-[11px] text-slate-500">{s.n}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── How it works ── */}
        <section id="how" className="scroll-mt-16">
          <div className={`${WRAP} py-20`}>
            <SectionHeading index="01" accent="How it works" title={<>Try five fixes at once. Let the tests decide.</>}>
              Trying fixes one after another is slow. On ultra-fast open models Tachyon tries five at once, each with a
              different strategy and a different model, and the real test suite picks the winner.
            </SectionHeading>
            <ol data-stagger className="grid gap-px overflow-hidden rounded-lg border border-edge bg-edge sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, i) => (
                <li key={step.title} data-reveal className="t-card bg-panel p-5">
                  <span className="font-mono text-[11px] text-fast">0{i + 1}</span>
                  <h3 className="mt-2 font-semibold text-slate-100">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.body}</p>
                </li>
              ))}
            </ol>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div data-reveal className="t-card rounded-lg border border-edge bg-panel p-6">
                <h3 className="font-mono text-[11px] tracking-[0.14em] text-slate-500 uppercase">Real execution only</h3>
                <ul className="mt-4 list-disc space-y-2 pl-4 text-sm text-slate-400 marker:text-slate-600">
                  {guarantees.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
              <div data-reveal className="t-card rounded-lg border border-edge bg-panel p-6">
                <h3 className="font-mono text-[11px] tracking-[0.14em] text-slate-500 uppercase">Telemetry: measured vs estimated</h3>
                <dl className="mt-4 space-y-4 text-sm">
                  <div>
                    <dt className="font-mono text-xs tracking-wider text-fast uppercase">TTGP · measured</dt>
                    <dd className="mt-1 text-slate-400">Time to First Green Patch: from launch to the first patch that passes the real tests.</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-xs tracking-wider text-fast uppercase">Aggregate tok/s · measured</dt>
                    <dd className="mt-1 text-slate-400">Real streamed tokens across all 5 lanes, corrected to the provider&apos;s exact counts when each stream ends.</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-xs tracking-wider text-closed uppercase">Speedup and cost · estimates</dt>
                    <dd className="mt-1 text-slate-400">
                      Speedup is the sum of each lane&apos;s measured time divided by the measured parallel wall time. Cost is
                      token counts at Fireworks list prices, compared with one frontier-model run. Labelled &ldquo;est.&rdquo; everywhere.
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* ── Measured ── */}
        <section id="measured" className="scroll-mt-16 border-t border-edge bg-panel-2/60">
          <div className={`${WRAP} py-20`}>
            <SectionHeading index="02" accent="Measured" title={<>Measured, not promised.</>}>
              Four real TypeScript bugs, run with <span className="font-mono text-[13px] text-slate-300">npm run race:live</span> on
              2026-12-18. Every lane result came from the sandbox. Numbers vary run to run.
            </SectionHeading>
            <div data-reveal className="overflow-x-auto rounded-lg border border-edge bg-panel">
              <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-edge font-mono text-[10.5px] tracking-[0.12em] text-slate-500 uppercase">
                    <th className="px-4 py-3 font-medium">Bug</th>
                    <th className="px-4 py-3 font-medium">Baseline</th>
                    <th className="px-4 py-3 font-medium">Lanes passed</th>
                    <th className="px-4 py-3 font-medium">First green patch</th>
                    <th className="px-4 py-3 font-medium">Aggregate tok/s</th>
                    <th className="px-4 py-3 font-medium">Speedup (est.)</th>
                  </tr>
                </thead>
                <tbody data-stagger className="font-mono text-[13px] tabular">
                  {MEASURED.map((r) => (
                    <tr key={r.bug} data-reveal className="border-b border-edge/60 last:border-0">
                      <td className="px-4 py-3 font-sans text-[13.5px] text-slate-200">{r.bug}</td>
                      <td className="px-4 py-3 text-fail">{r.baseline}</td>
                      <td className="px-4 py-3 text-pass">{r.lanes}</td>
                      <td className="px-4 py-3 text-slate-100">{r.ttgp}</td>
                      <td className="px-4 py-3 text-slate-300">{r.tps}</td>
                      <td className="px-4 py-3 text-slate-300">{r.speedup}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 font-mono text-[10.5px] text-slate-600 md:hidden">swipe the table sideways →</p>
            <p className="mt-3 font-mono text-[11px] text-slate-500">
              Baseline and lanes passed: measured · First green patch and aggregate tok/s: measured · Speedup: estimate.
            </p>
          </div>
        </section>

        {/* ── Features ── */}
        <section id="features" className="scroll-mt-16">
          <div className={`${WRAP} py-20`}>
            <SectionHeading index="03" accent="Inside the racer" title={<>More than a race. It checks its own work.</>} />
            <div data-stagger className="grid gap-px overflow-hidden rounded-lg border border-edge bg-edge sm:grid-cols-2 lg:grid-cols-4">
              {features.map((f) => (
                <div key={f.title} data-reveal className="t-card bg-panel p-5">
                  <h3 className="font-semibold text-slate-100">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Lanes ── */}
        <section id="lanes" className="scroll-mt-16 border-t border-edge bg-panel-2/60">
          <div className={`${WRAP} py-20`}>
            <SectionHeading index="04" accent="The five lanes" title={<>Five strategies. Four models. One winner.</>}>
              Every lane gets the same failing code, tests and trace, plus its own strategy, temperature and Fireworks
              open-weight model, so the race covers different kinds of fixes and different kinds of mistakes.
            </SectionHeading>
            <div data-stagger className="grid gap-px overflow-hidden rounded-lg border border-edge bg-edge sm:grid-cols-2 lg:grid-cols-5">
              {LANE_SPECS.map((lane, i) => (
                <div key={lane.id} data-reveal className="t-card bg-panel p-4">
                  <div className="flex items-baseline justify-between font-mono text-[11px]">
                    <span className="text-slate-500">L{i + 1}</span>
                    <span className="text-slate-600">t={lane.temperature}</span>
                  </div>
                  <h3 className="mt-1 font-semibold text-slate-100">{lane.name}</h3>
                  <p className="mt-2 text-sm leading-snug text-slate-400">{lane.strategy}</p>
                  <p className="mt-3 border-t border-edge pt-2 font-mono text-[11px] text-fast" title={DEFAULT_LANE_MODELS[lane.id]}>
                    {laneModelLabel(DEFAULT_LANE_MODELS[lane.id])}
                  </p>
                </div>
              ))}
            </div>
            <div data-reveal className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-closed/40 bg-closed/[0.06] p-4 text-sm">
              <ChevronsUp className="size-4 text-closed" />
              <span className="font-semibold text-closed">Tier 2 · Closed escalation</span>
              <span className="text-slate-400">
                If all five fail, a closed frontier model (Claude or GPT) gets every failed diff and its real sandbox trace.
                Without a closed key, Tachyon falls back to Kimi K3.1 Pro and labels it as a fallback.
              </span>
              <span className="ml-auto font-mono text-xs text-slate-500">{escalation ? escalation.label : "configure ANTHROPIC_API_KEY"}</span>
            </div>
          </div>
        </section>

        {/* ── Scenarios ── */}
        <section id="scenarios" className="scroll-mt-16">
          <div className={`${WRAP} py-20`}>
            <SectionHeading index="05" accent="Bugs to try" title={<>Four gnarly bugs, already failing.</>}>
              Each is a realistic TypeScript module with a test suite that fails on the shipped code. You can also paste
              your own code and tests.
            </SectionHeading>
            <div data-stagger className="grid gap-4 md:grid-cols-2">
              {SCENARIOS.map((s) => (
                <article key={s.id} data-reveal className="t-card flex flex-col rounded-lg border border-edge bg-panel p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-100">{s.title}</h3>
                      <p className="mt-0.5 text-sm text-slate-400">{s.subtitle}</p>
                    </div>
                    <span className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${DIFFICULTY[s.difficulty]}`}>
                      {s.difficulty}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-500">{s.description}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {s.tags.map((tag) => (
                      <span key={tag} className="rounded bg-edge/70 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-400">
                        {tag}
                      </span>
                    ))}
                    <span className="ml-auto font-mono text-[11px] text-slate-500">
                      {s.filename} · {testCount(s.testCode)} tests
                    </span>
                  </div>
                </article>
              ))}
            </div>
            <div data-reveal className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-edge-strong p-4 text-sm">
              <span className="font-semibold text-slate-200">Custom Code</span>
              <span className="text-slate-400">Bring any TypeScript module plus a node:test suite that imports from ./solution.</span>
            </div>
          </div>
        </section>

        {/* ── Setup ── */}
        <section id="setup" className="scroll-mt-16 border-t border-edge bg-panel-2/60">
          <div className={`${WRAP} py-20`}>
            <SectionHeading index="06" accent="Setup" title={<>Running in two minutes.</>} />
            <div data-stagger className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
              <div data-reveal className="t-card rounded-lg border border-edge bg-panel p-5">
                <span className="font-mono text-xs text-fast">01 · required</span>
                <h3 className="mt-2 font-semibold text-slate-100">Fireworks API key</h3>
                <p className="mt-2 text-sm text-slate-400">
                  Powers the five fast lanes. By default they run on {modelCount} Fireworks open-weight models: DeepSeek V4.1
                  Flash 1214 and 1017, Kimi K3.1 Pro and GLM 5.3 Flash. Override any lane with{" "}
                  <code className="font-mono text-slate-300">FIREWORKS_LANE_MODELS</code>.
                </p>
                <div className="mt-4">
                  <KeyLink href={FIREWORKS_API_KEYS_URL}>Create key</KeyLink>
                </div>
              </div>
              <div data-reveal className="t-card rounded-lg border border-edge bg-panel p-5">
                <span className="font-mono text-xs text-closed">02 · optional</span>
                <h3 className="mt-2 font-semibold text-slate-100">Claude API key</h3>
                <p className="mt-2 text-sm text-slate-400">
                  Enables closed-model Tier 2 escalation. Without it, Tachyon falls back to Kimi K3.1 Pro and labels the
                  badge as a Fireworks fallback.
                </p>
                <div className="mt-4">
                  <KeyLink href={ANTHROPIC_API_KEYS_URL}>Create key</KeyLink>
                </div>
              </div>
              <div data-reveal className="t-card rounded-lg border border-edge bg-panel p-5">
                <span className="font-mono text-xs text-pass">03 · run</span>
                <h3 className="mt-2 font-semibold text-slate-100">Add to .env.local and restart</h3>
                <pre className="scroll-thin mt-3 overflow-x-auto rounded border border-edge bg-panel-2 p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
{`cp .env.example .env.local
# FIREWORKS_API_KEY=fw_...
# ANTHROPIC_API_KEY=sk-ant-...   (optional)
npm run dev
# port busy?  npm run dev -- -p 3001`}
                </pre>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-foot">
        <div className={WRAP}>
          <div className="foot-grid">
            <div className="foot-brand-col">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <span className="flex size-7 items-center justify-center rounded-md border border-fast/50 bg-fast/10">
                  <svg viewBox="0 0 24 24" className="size-4 text-fast" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                    <path d="M3 12h6M2 7h9M4 17h7" strokeLinecap="round" />
                    <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="font-mono text-sm font-bold tracking-[0.2em] text-slate-100">TACHYON</span>
              </Link>
              <p className="foot-desc">
                Tachyon is a live speculative patch racer. When tests fail, five lanes on four Fireworks ultra-fast
                open-weight models race fixes in parallel, every patch is verified in a real sandbox, and the first green
                one wins. If all five fail, Tier 2 escalation takes over.
              </p>
              <div className="foot-social">
                <a href="https://github.com/mrnetwork0001/tachyon" target="_blank" rel="noopener noreferrer" aria-label="Tachyon on GitHub">
                  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
                  </svg>
                </a>
              </div>
            </div>
            <nav className="foot-col" aria-label="Tachyon">
              <h4>Tachyon</h4>
              <ul>
                <li><Link href="/app">Launch the racer</Link></li>
                <li><a href="#how">How it works</a></li>
                <li><a href="#measured">Measured results</a></li>
                <li><a href="#features">Features</a></li>
                <li><a href="#lanes">The five lanes</a></li>
                <li><a href="#scenarios">Bugs to try</a></li>
              </ul>
            </nav>
            <nav className="foot-col" aria-label="Build">
              <h4>Build</h4>
              <ul>
                <li><a href="#setup">Setup</a></li>
                <li><a href="https://github.com/mrnetwork0001/tachyon" target="_blank" rel="noopener noreferrer">Source on GitHub</a></li>
                <li><a href="/replay">Race replays</a></li>
                <li><a href={FIREWORKS_MODELS_URL} target="_blank" rel="noopener noreferrer">Fireworks model library</a></li>
              </ul>
            </nav>
            <nav className="foot-col" aria-label="Fireworks">
              <h4>Fireworks</h4>
              <ul>
                <li><a href={FIREWORKS_API_KEYS_URL} target="_blank" rel="noopener noreferrer">Create an API key</a></li>
                <li><a href="https://fireworks.ai/product/nexus" target="_blank" rel="noopener noreferrer">Fireworks Nexus</a></li>
                <li><a href="https://ultra-fast-buildathon.fireworks.ai/" target="_blank" rel="noopener noreferrer">Ultra-fast Buildathon</a></li>
                <li><a href={ANTHROPIC_API_KEYS_URL} target="_blank" rel="noopener noreferrer">Claude API keys (Tier 2)</a></li>
              </ul>
            </nav>
          </div>
          <div className="foot-bottom">
            <span>TACHYON · live speculative patch racer</span>
            <span>Next.js · Fireworks AI · node:test sandbox</span>
            <span>Built for the Fireworks Ultra-fast Buildathon · Indie track</span>
          </div>
        </div>
      </footer>
      <LandingEffects />
    </div>
  );
}
