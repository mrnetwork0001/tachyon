"use client";

// Phone navigation for the landing page, adapted from the Truvian landing's left drawer:
// a hamburger opens a slide-in panel with large touch rows, secondary links and a pinned
// Launch App button. A sticky bottom "Launch App" bar appears once the hero scrolls away.

import { ArrowUpRight, ChevronRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface MobileNavProps {
  links: { href: string; label: string }[];
  apiKeysUrl: string;
  githubUrl: string;
}

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex size-7 items-center justify-center rounded-md border border-fast/50 bg-fast/10">
        <svg viewBox="0 0 24 24" className="size-4 text-fast" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
          <path d="M3 12h6M2 7h9M4 17h7" strokeLinecap="round" />
          <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="font-mono text-sm font-bold tracking-[0.2em] text-slate-100">TACHYON</span>
    </span>
  );
}

export function MobileNav({ links, apiKeysUrl, githubUrl }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const [mounted, setMounted] = useState(false);
  const burgerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => setMounted(true), []);

  const close = useCallback(() => {
    setOpen(false);
    burgerRef.current?.focus();
  }, []);

  // Lock page scroll while the drawer is open; close on Escape.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // Sticky bottom CTA: shown after the hero is scrolled past, hidden near the footer.
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const nearBottom = y + window.innerHeight > document.documentElement.scrollHeight - 520;
      setShowBar(y > 560 && !nearBottom);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <button
        ref={burgerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="mobile-nav"
        className="ml-auto flex size-10 items-center justify-center rounded-md border border-edge text-slate-300 active:bg-edge/60 md:hidden"
      >
        <Menu className="size-5" />
      </button>
      {mounted &&
        createPortal(
          <>
            {/* Drawer */}
            <div aria-hidden={!open} className={`fixed inset-0 z-50 md:hidden ${open ? "" : "pointer-events-none"}`}>
              <div
                onClick={close}
                className={`absolute inset-0 bg-black/65 backdrop-blur-sm transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
              />
              <aside
                id="mobile-nav"
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
                inert={!open}
                className={`absolute inset-y-0 left-0 flex w-[84%] max-w-[330px] flex-col border-r border-edge bg-panel shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
                  open ? "translate-x-0" : "-translate-x-full"
                }`}
              >
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-edge px-4">
                  <Link href="/" onClick={close} aria-label="Tachyon home">
                    <Logo />
                  </Link>
                  <button
                    ref={closeRef}
                    type="button"
                    onClick={close}
                    aria-label="Close menu"
                    className="flex size-10 items-center justify-center rounded-md text-slate-400 active:bg-edge/60"
                  >
                    <X className="size-5" />
                  </button>
                </div>

                <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pt-4">
                  <p className="font-mono text-[10.5px] tracking-[0.18em] text-slate-500 uppercase">Menu</p>
                  <nav aria-label="Page sections" className="mt-2">
                    {links.map((l) => (
                      <a
                        key={l.href}
                        href={l.href}
                        onClick={close}
                        className="flex h-14 items-center justify-between border-b border-edge/70 text-[17px] text-slate-200 active:text-fast"
                      >
                        {l.label}
                        <ChevronRight className="size-4 text-slate-600" />
                      </a>
                    ))}
                  </nav>
                  <p className="mt-6 font-mono text-[10.5px] tracking-[0.18em] text-slate-500 uppercase">Also</p>
                  <div className="mt-2 flex flex-col">
                    <a
                      href={apiKeysUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={close}
                      className="flex h-12 items-center justify-between border-b border-edge/50 font-mono text-[12.5px] text-slate-400 active:text-slate-100"
                    >
                      Get a Fireworks API key <ArrowUpRight className="size-3.5 text-slate-600" />
                    </a>
                    <Link
                      href="/replay"
                      onClick={close}
                      className="flex h-12 items-center justify-between border-b border-edge/50 font-mono text-[12.5px] text-slate-400 active:text-slate-100"
                    >
                      Race replays <ChevronRight className="size-3.5 text-slate-600" />
                    </Link>
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={close}
                      className="flex h-12 items-center justify-between font-mono text-[12.5px] text-slate-400 active:text-slate-100"
                    >
                      Source on GitHub <ArrowUpRight className="size-3.5 text-slate-600" />
                    </a>
                  </div>
                </div>

                <div className="shrink-0 border-t border-edge px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                  <Link
                    href="/app"
                    onClick={close}
                    className="flex h-12 w-full items-center justify-center rounded-md bg-fast text-base font-semibold text-ink active:bg-cyan-300"
                  >
                    Launch App
                  </Link>
                </div>
              </aside>
            </div>

            {/* Sticky bottom CTA on phones */}
            <div
              aria-hidden={!showBar || open}
              className={`fixed inset-x-0 bottom-0 z-40 border-t border-edge bg-ink/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-300 md:hidden ${
                showBar && !open ? "translate-y-0" : "translate-y-full"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[10.5px] tracking-[0.12em] text-slate-400 uppercase">5 strategies · 4 models</p>
                  <p className="truncate text-[11.5px] text-slate-500">Real sandbox · first green patch wins</p>
                </div>
                <Link
                  href="/app"
                  tabIndex={showBar && !open ? 0 : -1}
                  className="flex h-11 shrink-0 items-center justify-center rounded-md bg-fast px-6 text-[15px] font-semibold text-ink active:bg-cyan-300"
                >
                  Launch App
                </Link>
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
