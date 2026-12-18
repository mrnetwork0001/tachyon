import { ChevronsUp, CircleCheck, ExternalLink, KeyRound } from "lucide-react";
import Link from "next/link";
import { RaceSchematic } from "@/components/landing/RaceSchematic";
import { describeEscalation } from "@/lib/escalation";
import { getFireworksConfig } from "@/lib/fireworks";
import { shortModel } from "@/lib/format";
import { LANE_SPECS } from "@/lib/lanes";
import { ANTHROPIC_API_KEYS_URL, FIREWORKS_API_KEYS_URL } from "@/lib/links";
import { SCENARIOS } from "@/lib/scenarios";

// Key-status chip reflects .env.local at request time.
export const dynamic = "force-dynamic";

const DIFFICULTY = {
  hard: "border-slate-500/50 text-slate-300",
  gnarly: "border-closed/50 text-closed",
  brutal: "border-fail/50 text-fail",
} as const;

function LaunchButton({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <Link
      href="/app"
      className={`inline-flex items-center rounded-md bg-fast font-semibold text-ink transition-colors hover:bg-cyan-300 ${
        size === "lg" ? "h-12 px-6 text-base" : "h-9 px-4 text-sm"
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
      className={`inline-flex items-center gap-2 rounded-md border border-edge-strong bg-panel font-medium text-slate-200 transition-colors hover:border-fast/50 hover:text-white ${
        size === "lg" ? "h-12 px-5 text-base" : "h-9 px-3.5 text-sm"
      }`}
    >
      <KeyRound className="size-4 text-fast" />
      {children}
      <ExternalLink className="size-3.5 text-slate-500" />
    </a>
  );
}

function SectionHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 max-w-2xl">
      <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">{title}</h2>
      {children && <p className="mt-3 text-slate-400">{children}</p>}
    </div>
  );
}

export default function Landing() {
  const fw = getFireworksConfig();
  const escalation = describeEscalation();
  const testCount = (code: string) => (code.match(/^test\(/gm) ?? []).length;

  const steps = [
    {
      title: "Capture the real failure",
      body: "Tachyon runs your failing test suite once in the sandbox and records the exact assertion output.",
    },
    {
      title: "Race 5 hypotheses",
      body: "Five lanes on a Fireworks open-weight model stream fixes in parallel, each with a different debugging strategy.",
    },
    {
      title: "Verify by execution",
      body: "Every candidate runs against the real tests in an isolated sandbox. The first patch that passes is the winner.",
    },
    {
      title: "Escalate if all fail",
      body: "All 5 failed diffs and their real traces go to a closed frontier model. Its patch is verified in the sandbox too.",
    },
  ];

  const guarantees = [
    "Every PASS / FAIL badge is a real node:test run, never a model's opinion",
    "A fresh temp directory per run, with only solution.ts and solution.test.ts written",
    "Spawned with shell: false and a minimal environment, so API keys never reach candidate code",
    "Hard 8-second limit: the whole process group is SIGKILLed",
    "Sandbox directory removed in finally, every time",
  ];

  return (
    <div className="min-h-screen">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-40 border-b border-edge bg-ink/85 backdrop-blur">
        <nav className="mx-auto flex max-w-[calc(50%+36rem)] items-center gap-6 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md border border-fast/50 bg-fast/10">
              <svg viewBox="0 0 24 24" className="size-4 text-fast" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                <path d="M3 12h6M2 7h9M4 17h7" strokeLinecap="round" />
                <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="font-mono text-sm font-bold tracking-[0.2em] text-slate-100">TACHYON</span>
          </Link>
          <div className="hidden items-center gap-5 text-sm text-slate-400 md:flex">
            <a href="#how" className="hover:text-slate-100">How it works</a>
            <a href="#lanes" className="hover:text-slate-100">Lanes</a>
            <a href="#scenarios" className="hover:text-slate-100">Scenarios</a>
            <a href="#setup" className="hover:text-slate-100">Setup</a>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <a
              href={FIREWORKS_API_KEYS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 px-2 text-sm text-slate-400 hover:text-slate-100 sm:inline-flex"
            >
              Get API key <ExternalLink className="size-3.5" />
            </a>
            <LaunchButton />
          </div>
        </nav>
      </header>

      <main>
        {/* ── Hero ── */}
        <section className="mx-auto grid max-w-[calc(50%+36rem)] items-center gap-12 px-5 pt-16 pb-20 lg:grid-cols-[1.2fr_1fr] lg:pt-24">
          <div>
            <p className="font-mono text-xs text-slate-500">Fireworks Ultra-fast Buildathon · Indie track · open + closed weights</p>
            <h1 className="mt-6 text-4xl leading-[1.05] font-semibold tracking-tight text-slate-50 sm:text-5xl lg:text-[3.4rem]">
              Five patches race.
              <br />
              The first green one wins.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-400">
              Tachyon takes failing code and its failing tests, and races five speculative fixes on Fireworks ultra-fast
              open models. Each fix runs against the real test suite in an isolated sandbox, and the first verified
              green patch is ready to apply in one click. If all five fail, a closed frontier model takes over.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LaunchButton size="lg" />
              <KeyLink href={FIREWORKS_API_KEYS_URL} size="lg">
                Get a Fireworks API key
              </KeyLink>
            </div>
            <p className="mt-5 flex items-center gap-2 font-mono text-xs">
              {fw.configured ? (
                <>
                  <CircleCheck className="size-3.5 text-pass" />
                  <span className="text-pass">Fireworks key detected</span>
                  <span className="text-slate-500">· {shortModel(fw.fastModel)} × 5 lanes · ready to race</span>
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
          <RaceSchematic />
        </section>

        {/* ── How it works ── */}
        <section id="how" className="scroll-mt-20 border-t border-edge bg-panel-2/60">
          <div className="mx-auto max-w-[calc(50%+36rem)] px-5 py-20">
            <SectionHeading title="How it works">
              Trying five fixes one after another is slow. On ultra-fast open models Tachyon tries all five at once,
              and the test suite decides which one wins.
            </SectionHeading>
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, i) => (
                <li key={step.title} className="relative rounded-lg border border-edge bg-panel p-5">
                  <span className="absolute top-5 right-5 font-mono text-xs text-slate-600">0{i + 1}</span>
                  <h3 className="pr-8 font-semibold text-slate-100">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.body}</p>
                </li>
              ))}
            </ol>

            <div className="mt-10 grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-edge bg-panel p-6">
                <h3 className="text-sm font-semibold text-slate-100">Real execution only</h3>
                <ul className="mt-4 list-disc space-y-2 pl-4 text-sm text-slate-400 marker:text-slate-600">
                  {guarantees.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-edge bg-panel p-6">
                <h3 className="text-sm font-semibold text-slate-100">Telemetry</h3>
                <dl className="mt-4 space-y-4 text-sm">
                  <div>
                    <dt className="font-mono text-xs tracking-wider text-fast uppercase">TTGP</dt>
                    <dd className="mt-1 text-slate-400">Time to First Green Patch: from launch to the first patch that passes the real tests.</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-xs tracking-wider text-fast uppercase">Aggregate tok/s</dt>
                    <dd className="mt-1 text-slate-400">Real streamed tokens across all 5 lanes, corrected to the provider&apos;s exact counts when each stream ends.</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-xs tracking-wider text-fast uppercase">Speedup vs sequential (est.)</dt>
                    <dd className="mt-1 text-slate-400">An estimate: the sum of every lane&apos;s measured generation and test time, divided by the measured parallel wall-clock time.</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* ── Lanes ── */}
        <section id="lanes" className="mx-auto max-w-[calc(50%+36rem)] scroll-mt-20 px-5 py-20">
          <SectionHeading title="The five lanes">
            Every lane gets the same failing code, tests and trace, plus its own strategy and temperature, so each one
            tries a different kind of fix.
          </SectionHeading>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {LANE_SPECS.map((lane, i) => (
              <div key={lane.id} className="rounded-lg border border-edge bg-panel p-4">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[11px] text-slate-500">L{i + 1}</span>
                  <span className="font-mono text-[11px] text-slate-600">t={lane.temperature}</span>
                </div>
                <h3 className="mt-1 font-semibold text-slate-100">{lane.name}</h3>
                <p className="mt-2 text-sm leading-snug text-slate-400">{lane.strategy}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-closed/40 bg-closed/[0.06] p-4 text-sm">
            <ChevronsUp className="size-4 text-closed" />
            <span className="font-semibold text-closed">Tier 2 · Closed escalation</span>
            <span className="text-slate-400">
              If all five fail, a closed frontier model (Claude or GPT) gets every failed diff and its real sandbox trace.
            </span>
            <span className="ml-auto font-mono text-xs text-slate-500">{escalation ? escalation.label : "configure ANTHROPIC_API_KEY"}</span>
          </div>
        </section>

        {/* ── Scenarios ── */}
        <section id="scenarios" className="scroll-mt-20 border-t border-edge bg-panel-2/60">
          <div className="mx-auto max-w-[calc(50%+36rem)] px-5 py-20">
            <SectionHeading title="Bugs to try">
              Four TypeScript modules, each with a test suite that fails on the shipped code. You can also paste your own
              code and tests.
            </SectionHeading>
            <div className="grid gap-4 md:grid-cols-2">
              {SCENARIOS.map((s) => (
                <article key={s.id} className="flex flex-col rounded-lg border border-edge bg-panel p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-100">{s.title}</h3>
                      <p className="mt-0.5 text-sm text-slate-400">{s.subtitle}</p>
                    </div>
                    <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${DIFFICULTY[s.difficulty]}`}>
                      {s.difficulty}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-500">{s.description}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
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
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-edge-strong p-4 text-sm">
              <span className="font-semibold text-slate-200">Custom Code</span>
              <span className="text-slate-400">Bring any TypeScript module plus a node:test suite that imports from ./solution.</span>
            </div>
          </div>
        </section>

        {/* ── Setup ── */}
        <section id="setup" className="mx-auto max-w-[calc(50%+36rem)] scroll-mt-20 px-5 py-20">
          <SectionHeading title="Setup" />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-edge bg-panel p-5">
              <span className="font-mono text-xs text-fast">01 · required</span>
              <h3 className="mt-2 font-semibold text-slate-100">Fireworks API key</h3>
              <p className="mt-2 text-sm text-slate-400">
                Powers the five fast lanes. The default lane model is Fireworks&apos; ultra-fast DeepSeek V4.1 Flash; set{" "}
                <code className="font-mono text-slate-300">FIREWORKS_FAST_MODEL</code> to use another.
              </p>
              <div className="mt-4">
                <KeyLink href={FIREWORKS_API_KEYS_URL}>Create key</KeyLink>
              </div>
            </div>
            <div className="rounded-lg border border-edge bg-panel p-5">
              <span className="font-mono text-xs text-closed">02 · optional</span>
              <h3 className="mt-2 font-semibold text-slate-100">Claude API key</h3>
              <p className="mt-2 text-sm text-slate-400">
                Enables closed-model Tier 2 escalation. Without it, Tachyon falls back to a stronger Fireworks reasoning
                model and labels it clearly.
              </p>
              <div className="mt-4">
                <KeyLink href={ANTHROPIC_API_KEYS_URL}>Create key</KeyLink>
              </div>
            </div>
            <div className="rounded-lg border border-edge bg-panel p-5">
              <span className="font-mono text-xs text-pass">03 · run</span>
              <h3 className="mt-2 font-semibold text-slate-100">Add to .env.local and restart</h3>
              <pre className="scroll-thin mt-3 overflow-x-auto rounded border border-edge bg-panel-2 p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
{`cp .env.example .env.local
# FIREWORKS_API_KEY=fw_...
# FIREWORKS_FAST_MODEL=accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast
# ANTHROPIC_API_KEY=sk-ant-...   (optional)
npm run dev`}
              </pre>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-edge">
        <div className="mx-auto flex max-w-[calc(50%+36rem)] flex-wrap items-center justify-between gap-3 px-5 py-6 font-mono text-[11px] text-slate-500">
          <span>TACHYON · live speculative patch racer</span>
          <span>Next.js · Fireworks AI · node:test sandbox</span>
        </div>
      </footer>
    </div>
  );
}
