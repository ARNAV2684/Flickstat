"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

const wordmarkClass =
  "text-center text-[16vw] border-1.5 border-greys-700 leading-[0.90] font-black tracking-[-0.05em] text-transparent";

// Spotlight mask: only the part of the glowing outline near the cursor shows.
// --glow-x / --glow-y are written straight to the DOM on pointer move, so
// following the cursor never re-renders React.
const glowMask =
  "radial-gradient(circle 14vw at var(--glow-x, 40%) var(--glow-y, 40%), #000 0%, #000 25%, transparent 100%)";

/**
 * The footer's stadium band with the outlined "flickstat" wordmark. On
 * hover-capable devices the outline lights up orange around the cursor.
 * Decorative only: hidden from screen readers, never focusable.
 */
export function FooterWordmark({ children }: { children: ReactNode }) {
  const glowRef = useRef<HTMLDivElement>(null);

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const el = glowRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--glow-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--glow-y", `${e.clientY - rect.top}px`);
  }

  return (
    <div
      aria-hidden="true"
      onPointerMove={handlePointerMove}
      className="group relative h-[clamp(9rem,22vw,20rem)] select-none overflow-hidden"
    >
      {children}
      <div className="pointer-events-none absolute inset-x-0 bottom-[17%]">
        <div
          className={`${wordmarkClass} opacity-65 [-webkit-text-stroke:1px_var(--color-greys-700)]`}
        >
          flickstat
        </div>
        <div
          ref={glowRef}
          style={{ maskImage: glowMask, WebkitMaskImage: glowMask }}
          className={`${wordmarkClass} absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none [-webkit-text-stroke:1.5px_var(--color-orange-400)] drop-shadow-[0_0_6px_var(--color-orange-600)]`}
        >
          flickstat
        </div>
      </div>
    </div>
  );
}
