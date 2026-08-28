"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Site-wide maintenance notice.
 *
 * The 2026/27 season has just kicked off and the club-football data is
 * mid-ingest: La Liga's clubs have no crests or colours yet, its standings
 * resolve for only a handful of teams, and Flickstat Grades have no pool
 * until players clear the minutes floor. Rather than let a visitor read
 * half-built numbers as finished ones, we say so on arrival.
 *
 * Deliberately a notice, not a gate. Everything on the site still works and
 * the World Cup archive is complete and correct — blocking the whole product
 * to caveat one section would cost more than it protects.
 *
 * Shown once per browser session (sessionStorage), so a visitor reading four
 * pages sees it once, but someone returning tomorrow — while the caveat is
 * still true — sees it again. A persistent dismissal would outlive the
 * maintenance window it describes.
 *
 * REMOVE THIS COMPONENT (and its mount in app/layout.tsx) once the 2026/27
 * ingest is complete. It is deliberately self-contained so that deletion is
 * a two-line change.
 */

const SESSION_KEY = "flickstat:maintenance-notice-seen";

/** sessionStorage throws in some privacy modes — never let that break the page. */
function alreadySeen(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    /* no-op — worst case the notice shows again this session */
  }
}

/* ── Visibility as an external store ──────────────────────────────────────
   "Has this session seen the notice?" lives in sessionStorage, not in React,
   so it is read through useSyncExternalStore rather than pulled into state by
   a mount effect. Two things fall out of that for free:

   - `getServerSnapshot` returns false, so the dialog is never in the
     prerendered HTML. Pages here are cached with `cacheLife("max")`, and a
     notice baked into that output would outlive the maintenance window by as
     long as the page stayed cached.
   - No setState-in-an-effect, which is a lint error in this codebase (and a
     cascading render besides).                                             */

let dismissedThisPageLoad = false;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function getSnapshot(): boolean {
  return !dismissedThisPageLoad && !alreadySeen();
}

/** Never render during SSR — see the note above about cached HTML. */
function getServerSnapshot(): boolean {
  return false;
}

export function MaintenanceNotice() {
  const open = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const closeRef = useRef<HTMLButtonElement>(null);

  const dismiss = useCallback(() => {
    markSeen();
    dismissedThisPageLoad = true;
    listeners.forEach((l) => l());
  }, []);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKeyDown);

    // Lock background scroll while the dialog is up.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    closeRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, dismiss]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="maintenance-title"
      aria-describedby="maintenance-body"
    >
      {/* Backdrop — click to dismiss. */}
      <button
        type="button"
        aria-label="Dismiss notice"
        onClick={dismiss}
        className="absolute inset-0 bg-black/70 backdrop-blur-[2px] cursor-default"
      />

      <div
        className={[
          "relative w-full max-w-[420px] rounded-[16px]",
          "bg-bg-elevated border border-text-primary/[0.08]",
          "shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6)]",
          "px-5 py-5 sm:px-6 sm:py-6",
          "animate-[maintenance-in_0.28s_cubic-bezier(0.2,0.7,0.2,1)]",
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[2px] text-accent">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-60 animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
            </span>
            Under maintenance
          </span>

          <button
            ref={closeRef}
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="-mr-1 -mt-1 shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-text-primary/40 hover:text-text-primary/80 hover:bg-text-primary/[0.06] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path
                d="M1 1L13 13M13 1L1 13"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <h2
          id="maintenance-title"
          className="text-[18px] font-black tracking-tight text-text-primary/90 mb-2"
        >
          We&rsquo;re updating the numbers
        </h2>

        <div
          id="maintenance-body"
          className="space-y-2.5 text-[13px] leading-relaxed text-text-primary/45"
        >
          <p>
            The 2026/27 season has just started and we&rsquo;re still ingesting
            it. Some club-football stats, crests and tables are incomplete
            right now &mdash; treat anything you see as provisional.
          </p>
          <p>
            We&rsquo;re going live with the correct, full data in{" "}
            <span className="text-text-primary/75 font-semibold">
              two to three days
            </span>
            . Thanks for bearing with us.
          </p>
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="mt-5 w-full rounded-lg bg-accent/[0.12] border border-accent/25 py-2.5 text-[13px] font-semibold text-accent hover:bg-accent/[0.18] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
