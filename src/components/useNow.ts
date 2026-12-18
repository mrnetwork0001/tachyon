"use client";

import { useEffect, useState } from "react";

/** performance.now(), refreshed every `intervalMs` while `active` (for live race clocks). */
export function useNow(active: boolean, intervalMs = 50): number {
  const [now, setNow] = useState(() => (typeof performance === "undefined" ? 0 : performance.now()));
  useEffect(() => {
    if (!active) return;
    setNow(performance.now());
    const id = setInterval(() => setNow(performance.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
