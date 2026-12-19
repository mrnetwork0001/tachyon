// Tachyon's own icon set. Angular, stroke-based glyphs drawn in the same language as the logo
// (speed lines + chevron), so the interface does not fall back to generic icon-pack shapes or
// emoji. Every icon uses currentColor and a 24px viewBox.

import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

function Svg({ children, strokeWidth = 2, ...rest }: P) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

/** The Tachyon mark: three speed lines and a chevron. */
export function TachyonMark(props: P) {
  return (
    <Svg strokeWidth={2.2} {...props}>
      <path d="M3 12h6M2 7h9M4 17h7" />
      <path d="M13 3l8 9-8 9" />
    </Svg>
  );
}

/** Verified pass: an angular tick. */
export function PassMark(props: P) {
  return (
    <Svg strokeWidth={2.4} {...props}>
      <path d="M4 13l5 5L20 6" />
    </Svg>
  );
}

/** Fail or close: an angular cross. */
export function FailMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  );
}

/** Winner: a checkered racing flag. */
export function WinnerFlag(props: P) {
  return (
    <Svg {...props}>
      <path d="M5 21V4" />
      <path d="M5 4h14v10H5" />
      <path d="M5 4h4.67v5H5zM14.33 4H19v5h-4.67zM9.67 9h4.66v5H9.67z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Tier 2 escalation: stacked chevrons. */
export function BoostMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M5 12l7-7 7 7" />
      <path d="M5 19l7-7 7 7" />
    </Svg>
  );
}

/** A lane stopped early: two bars at the finish. */
export function StopLaneMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M8 5v14M16 5v14" />
    </Svg>
  );
}

/** Sandbox verification: corner brackets around a tick. */
export function SandboxMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
      <path d="M8.5 12.5l2.4 2.4 4.6-5" />
    </Svg>
  );
}

/** Patch duel: two chevrons driving at each other. */
export function DuelMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M2 8l4 4-4 4M7 8l4 4-4 4" />
      <path d="M22 8l-4 4 4 4M17 8l-4 4 4 4" />
    </Svg>
  );
}

/** API key: an angular key. */
export function KeyMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M11 13l9.5-9.5M16 8l3 3M13.5 10.5l2 2" />
      <path d="M11.2 12.8a4.2 4.2 0 1 1-2.4-2.4" />
    </Svg>
  );
}

/** External link: an arrow leaving a corner. */
export function OutMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M7 17L17 7M9 7h8v8" />
    </Svg>
  );
}

/** Save or download a patch: an arrow into a tray. */
export function SaveMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />
    </Svg>
  );
}

/** Race report: a document with lane lines. */
export function ReportMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 12h7M9 16h7" />
    </Svg>
  );
}

/** Shareable replay: a circular replay arrow with a play head. */
export function ReplayMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
      <path d="M10.5 9l4.5 3-4.5 3z" fill="currentColor" />
    </Svg>
  );
}

/** Race history: a clock with speed lines. */
export function HistoryMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M3 5v4h4" />
      <path d="M3.6 9A9 9 0 1 1 3 12" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  );
}

/** Clear history: a bin. */
export function ClearMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6" />
    </Svg>
  );
}

/** Restore or restart: a circular arrow. */
export function ResetMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v5h5" />
    </Svg>
  );
}

/** Menu: the logo's speed lines. */
export function MenuMark(props: P) {
  return (
    <Svg strokeWidth={2.2} {...props}>
      <path d="M3 7h12M3 12h18M3 17h9" />
    </Svg>
  );
}

/** Small chevron pointing right. */
export function ChevronMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M9 5l7 7-7 7" />
    </Svg>
  );
}

/** A TypeScript file: document with a code chevron. */
export function FileCodeMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4" />
      <path d="M11 11l-2.5 3 2.5 3M14 11l2.5 3-2.5 3" />
    </Svg>
  );
}

/** Add a custom file: document with a plus. */
export function FilePlusMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M12 11v6M9 14h6" />
    </Svg>
  );
}

/** Bugs section: a lane with a defect notch. */
export function BugMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M8 4l8 8-8 8" />
      <path d="M3 7h4M3 12h3M3 17h4" />
    </Svg>
  );
}

/** Terminal output: a prompt chevron and a line. */
export function OutputMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M4 7l5 5-5 5M12 17h8" />
    </Svg>
  );
}

/** Sidebar: a pane with a rail. */
export function SidebarMark({ open = true, ...props }: P & { open?: boolean }) {
  return (
    <Svg {...props}>
      <path d="M4 5h16v14H4z" />
      <path d="M9 5v14" />
      {open ? <path d="M6.5 9L5.5 12l1 3" /> : <path d="M5.5 9l1 3-1 3" />}
    </Svg>
  );
}

/** Play: a filled triangle. */
export function PlayMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Stop: a filled square. */
export function StopMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M6 6h12v12H6z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Pause: two bars. */
export function PauseMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M8 5v14M16 5v14" strokeWidth={2.6} />
    </Svg>
  );
}

/** Skip to the result: a play head and a finish bar. */
export function SkipMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M5 5l8 7-8 7z" fill="currentColor" />
      <path d="M18 5v14" strokeWidth={2.4} />
    </Svg>
  );
}

/** Spinner: a three-quarter ring (add animate-spin). */
export function SpinnerMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M12 3a9 9 0 1 0 9 9" strokeWidth={2.4} />
    </Svg>
  );
}

/** Source code: angle brackets. */
export function SourceMark(props: P) {
  return (
    <Svg {...props}>
      <path d="M8 6l-5 6 5 6M16 6l5 6-5 6" />
    </Svg>
  );
}
