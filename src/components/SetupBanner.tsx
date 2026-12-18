import { KeyRound } from "lucide-react";

export function SetupBanner() {
  return (
    <section role="alert" className="flex flex-wrap items-start gap-3 rounded-lg border border-closed/50 bg-closed/[0.07] px-4 py-3 text-sm">
      <KeyRound className="mt-0.5 size-4 shrink-0 text-closed" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-closed">Setup required: FIREWORKS_API_KEY is not set</p>
        <p className="mt-0.5 text-xs text-slate-400">
          Copy <code className="font-mono text-slate-300">.env.example</code> to{" "}
          <code className="font-mono text-slate-300">.env.local</code>, add your Fireworks key (and optionally{" "}
          <code className="font-mono text-slate-300">ANTHROPIC_API_KEY</code> for Tier 2), then restart{" "}
          <code className="font-mono text-slate-300">npm run dev</code>. Baseline sandbox runs below still work without keys.
        </p>
      </div>
    </section>
  );
}
