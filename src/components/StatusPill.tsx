import { Check, Loader2, X } from "lucide-react";
import type { LaneStatus } from "@/lib/types";

const STYLES: Record<LaneStatus, { label: string; className: string }> = {
  idle: { label: "IDLE", className: "border-edge text-slate-500" },
  streaming: { label: "STREAMING", className: "border-fast/50 bg-fast/10 text-fast" },
  testing: { label: "TESTING", className: "border-closed/50 bg-closed/10 text-closed" },
  winner: { label: "WINNER", className: "border-pass bg-pass/15 text-pass" },
  passed: { label: "PASSED", className: "border-pass/50 bg-pass/10 text-pass" },
  failed: { label: "FAILED", className: "border-fail/50 bg-fail/10 text-fail" },
  error: { label: "ERROR", className: "border-fail/50 bg-fail/10 text-fail" },
};

export function StatusPill({ status }: { status: LaneStatus }) {
  const { label, className } = STYLES[status];
  const icon =
    status === "streaming" || status === "testing" ? (
      <Loader2 className="size-3 animate-spin" />
    ) : status === "winner" || status === "passed" ? (
      <Check className="size-3" />
    ) : status === "failed" || status === "error" ? (
      <X className="size-3" />
    ) : null;
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-1 rounded border px-1.5 font-mono text-[10px] font-semibold tracking-wider ${className}`}
    >
      {icon}
      {label}
    </span>
  );
}
