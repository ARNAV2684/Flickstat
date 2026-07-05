"use client";

import { useEffect, useState } from "react";

/**
 * Contact Us — a trigger beside the search entry point (desktop nav / mobile
 * search icon) that opens a popup on top of whatever page the visitor is on.
 * Signals the team is open for outside work, not just a "message us about a
 * bug" form (that's the footer's job).
 *
 * Two variants so the header can place one next to each of its own
 * breakpoint-specific search affordances (text nav-link on desktop, icon on
 * mobile) — same pattern as ThemeToggle, which is also rendered once per
 * breakpoint rather than switching internally, so there's no overlap zone
 * between the header's own md: split and a component-internal breakpoint.
 */
export function ContactButton({
  variant = "text",
  className,
}: {
  variant?: "text" | "icon";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {variant === "text" ? (
        <button
          onClick={() => setOpen(true)}
          className={
            className ??
            "inline-flex items-center px-3 py-1.5 rounded-full text-[12px] font-medium text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors"
          }
        >
          Contact
        </button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          aria-label="Contact us"
          className={
            className ??
            "flex items-center justify-center w-9 h-9 rounded-full hover:bg-bg-elevated transition-colors text-text-secondary"
          }
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 4h16v16H4z" opacity="0" />
            <path d="M21 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2m18 0v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8m18 0-9 6-9-6" />
          </svg>
        </button>
      )}
      {open && <ContactModal onClose={() => setOpen(false)} />}
    </>
  );
}

function ContactModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = orig;
    };
  }, []);

  return (
    <div
      className="fixed left-0 right-0 top-0 h-[100dvh] z-[70] flex items-center justify-center px-3 sm:px-0"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      <div
        className="relative w-full max-w-md mx-auto bg-bg-card border border-text-primary/[0.08] rounded-[var(--radius-card)] max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4 border-b border-text-primary/[0.06] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-[2px] text-accent">
              // say hi
            </p>
            <p className="text-[18px] font-bold text-text-primary mt-1">
              Contact Us
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 w-7 h-7 rounded-full bg-text-primary/[0.04] hover:bg-text-primary/[0.08] text-text-primary/55 hover:text-text-primary/85 flex items-center justify-center transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="px-5 py-5 space-y-4">
          <p className="text-[14px] leading-relaxed text-text-primary/80">
            FlickStat is built and run by a three-person team —{" "}
            <span className="font-semibold text-text-primary">Arnav Gupta</span>,{" "}
            <span className="font-semibold text-text-primary">Azeem</span>, and{" "}
            <span className="font-semibold text-text-primary">Vedant</span>. We
            design, build, and ship every part of it ourselves: the data
            pipeline, the World Cup live tracking, the stat pages, all of it.
          </p>

          <p className="text-[14px] leading-relaxed text-text-primary/80">
            We&apos;re open to freelance or contract work in{" "}
            <span className="font-semibold text-text-primary">AI/ML</span>,{" "}
            <span className="font-semibold text-text-primary">
              data cleaning &amp; pipeline engineering
            </span>
            , and{" "}
            <span className="font-semibold text-text-primary">
              full-stack web development
            </span>{" "}
            — if you&apos;ve got something that fits, we&apos;d love to hear
            from you.
          </p>

          <a
            href="mailto:flickstat@gmail.com"
            className="flex items-center gap-2 px-4 py-3 rounded-[var(--radius-card)] bg-text-primary/[0.04] border border-text-primary/[0.06] hover:bg-text-primary/[0.06] transition-colors text-[14px] font-semibold text-text-primary"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent shrink-0">
              <path d="M4 4h16v16H4z" opacity="0" />
              <path d="M21 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2m18 0v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8m18 0-9 6-9-6" />
            </svg>
            flickstat@gmail.com
          </a>
        </div>
      </div>
    </div>
  );
}
