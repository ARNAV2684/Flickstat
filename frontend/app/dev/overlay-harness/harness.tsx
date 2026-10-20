"use client";

import { useEffect, useState } from "react";
import { OverlayPanel } from "@/components/ui/overlay-panel";
import {
  useIsDesktop,
  usePrefersReducedMotion,
} from "@/components/ui/use-media-query";

/**
 * The checklist from FPL_MOBILE_TEAM_FLOW_PLAN.md Phase 1, made clickable.
 *
 * The page is deliberately taller than any viewport, and it reports the live
 * scroll offset, because "the page did not move" is the single hardest thing
 * to verify by eye and the easiest thing to get wrong (§4.1.6).
 */

/** Live `window.scrollY`, so the lock/restore behaviour is readable. */
function useScrollY(): number {
  const [y, setY] = useState(0);
  useEffect(() => {
    const onScroll = () => setY(Math.round(window.scrollY));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return y;
}

function Check({ children }: { children: React.ReactNode }) {
  return (
    <li className="text-[13px] leading-relaxed text-text-primary/60">
      {children}
    </li>
  );
}

function DemoButton({
  onClick,
  children,
  tone = "quiet",
}: {
  onClick?: () => void;
  children: React.ReactNode;
  tone?: "quiet" | "accent";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[44px] cursor-pointer rounded-[10px] border px-4 py-2.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
        tone === "accent"
          ? "border-orange-200 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-500/[0.08] text-orange-500 hover:bg-orange-100 dark:hover:bg-orange-500/[0.14]"
          : "border-text-primary/[0.08] text-text-primary/60 hover:border-text-primary/[0.16] hover:text-text-primary/90"
      }`}
    >
      {children}
    </button>
  );
}

export function OverlayHarness() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const scrollY = useScrollY();
  const isDesktop = useIsDesktop();
  const reduced = usePrefersReducedMotion();

  const describe = (v: boolean | null) =>
    v === null ? "null (not yet known)" : String(v);

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 md:max-w-3xl md:px-8">
      <h1 className="text-[21px] font-black tracking-tight text-text-primary/90">
        Overlay harness
      </h1>
      <p className="mt-1 text-[13px] text-text-primary/50">
        Phase 1 of the mobile fantasy flow. Dev-only route.
      </p>

      {/* ── Live readouts ── */}
      <dl className="mt-6 grid grid-cols-2 gap-4 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-4">
        {[
          ["window.scrollY", `${scrollY}px`],
          ["useIsDesktop()", describe(isDesktop)],
          ["reduced motion", describe(reduced)],
          ["open panels", `${Number(sheetOpen) + Number(drawerOpen)}`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
              {label}
            </dt>
            <dd className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-text-primary/90">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        <DemoButton tone="accent" onClick={() => setSheetOpen(true)}>
          Open bottom sheet
        </DemoButton>
        <DemoButton onClick={() => setDrawerOpen(true)}>
          Open drawer directly
        </DemoButton>
      </div>

      <h2 className="mt-8 text-[15px] font-semibold text-text-primary/90">
        What to check, on a real phone
      </h2>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <Check>
          <b>Scroll lock.</b> Scroll down so <code>scrollY</code> is a few
          hundred. Open the sheet. The page behind must not move, and must not
          rubber-band on iOS. Close it: <code>scrollY</code> must read the same
          number it did before.
        </Check>
        <Check>
          <b>Stacking.</b> From the sheet, open the drawer. The sheet stays
          visible underneath, dimmed. Close the drawer — the sheet is still
          open, and the page is still locked.
        </Check>
        <Check>
          <b>Escape.</b> With both open, one press closes the drawer only. A
          second press closes the sheet.
        </Check>
        <Check>
          <b>Focus.</b> Open the sheet with the keyboard. Focus lands on the
          dialog, Tab cycles inside it and never reaches the page behind. On
          close, focus is back on the button that opened it.
        </Check>
        <Check>
          <b>Inert.</b> With the drawer open, Tab must never land on a control
          in the sheet underneath.
        </Check>
        <Check>
          <b>Bottom nav.</b> Both panels cover it. It must not be tappable
          through the dim.
        </Check>
        <Check>
          <b>Safe area.</b> On a notched phone, the sheet&apos;s last control
          clears the home indicator.
        </Check>
        <Check>
          <b>Reduced motion.</b> With it on, panels appear and vanish with no
          slide, and closing still restores scroll and focus.
        </Check>
      </ol>

      {/* Something to scroll past, so the lock has an effect worth seeing. */}
      <div className="mt-8 space-y-3">
        {Array.from({ length: 40 }, (_, i) => (
          <p
            key={i}
            className="rounded-[10px] border border-text-primary/[0.05] px-4 py-3 text-[13px] text-text-primary/40"
          >
            Filler row {i + 1} — scroll past me, then open a panel.
          </p>
        ))}
      </div>

      {/* ── The sheet ── */}
      <OverlayPanel
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        side="bottom"
        label="Harness bottom sheet"
        height="60dvh"
      >
        <div className="flex items-center justify-center py-2.5">
          <span
            aria-hidden="true"
            className="h-1 w-9 rounded-full bg-text-primary/20"
          />
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          <h2 className="text-[16px] font-semibold text-text-primary">
            Bottom sheet (layer 0)
          </h2>
          <p className="mt-1 text-[13px] text-text-primary/50">
            Scrolls internally. The page behind must not.
          </p>

          <div className="mt-4 flex flex-wrap gap-3">
            <DemoButton tone="accent" onClick={() => setDrawerOpen(true)}>
              Open drawer over this
            </DemoButton>
            <DemoButton onClick={() => setSheetOpen(false)}>Close</DemoButton>
            <DemoButton>Tab target A</DemoButton>
            <DemoButton>Tab target B</DemoButton>
          </div>

          <div className="mt-4 space-y-2">
            {Array.from({ length: 15 }, (_, i) => (
              <p
                key={i}
                className="rounded-[8px] bg-text-primary/[0.02] px-3 py-2 text-[12.5px] text-text-primary/40"
              >
                Sheet content {i + 1}
              </p>
            ))}
          </div>
        </div>
      </OverlayPanel>

      {/* ── The drawer, one layer up ── */}
      <OverlayPanel
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        side="right"
        label="Harness side drawer"
        layer={1}
      >
        <div className="flex items-center gap-3 border-b border-text-primary/[0.06] px-4 py-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Back"
            className="flex size-11 cursor-pointer items-center justify-center rounded-full text-text-primary/60 hover:bg-text-primary/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            <span aria-hidden="true">←</span>
          </button>
          <h2 className="text-[15px] font-semibold text-text-primary">
            Drawer (layer 1)
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <p className="text-[13px] text-text-primary/50">
            Closing this returns to the sheet, still open, with the page still
            locked.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <DemoButton>Tab target C</DemoButton>
            <DemoButton>Tab target D</DemoButton>
          </div>
          <div className="mt-4 space-y-2">
            {Array.from({ length: 25 }, (_, i) => (
              <p
                key={i}
                className="rounded-[8px] bg-text-primary/[0.02] px-3 py-2 text-[12.5px] text-text-primary/40"
              >
                Drawer content {i + 1}
              </p>
            ))}
          </div>
        </div>
      </OverlayPanel>
    </div>
  );
}
