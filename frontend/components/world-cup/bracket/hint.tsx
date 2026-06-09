"use client";

import { useState } from "react";

/**
 * One-time, dismissible affordance teaching the two gestures. Session-only
 * (no storage, per project rules) — it just hides on dismiss for this view.
 */
export function Hint() {
  const [shown, setShown] = useState(true);
  if (!shown) return null;

  return (
    <div className="mt-4 flex items-center justify-center gap-3">
      <p className="font-mono text-[11px] uppercase tracking-[1.5px] text-white/30">
        Pinch / −+ to zoom · drag to explore
      </p>
      <button
        type="button"
        onClick={() => setShown(false)}
        aria-label="Dismiss hint"
        className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-white/40 transition hover:text-white/70"
      >
        Got it
      </button>
    </div>
  );
}
