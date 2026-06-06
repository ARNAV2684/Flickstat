"use client";

import { useRef } from "react";

/**
 * Horizontal drag-to-pan container for the wide desktop bracket. Hides the
 * scrollbar and lets the user grab-and-drag (mouse) to move across the
 * bracket; touch devices keep native horizontal scrolling. A drag that moves
 * is swallowed on click-capture so panning never triggers a card's link.
 */
export function PannableRow({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef({ down: false, moved: false, startX: 0, startLeft: 0 });

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return; // let touch use native scroll
    const el = ref.current;
    if (!el) return;
    state.current = {
      down: true,
      moved: false,
      startX: e.clientX,
      startLeft: el.scrollLeft,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || !state.current.down) return;
    const dx = e.clientX - state.current.startX;
    if (Math.abs(dx) > 4) state.current.moved = true;
    el.scrollLeft = state.current.startLeft - dx;
  };

  const end = () => {
    state.current.down = false;
  };

  const onClickCapture = (e: React.MouseEvent) => {
    if (state.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerLeave={end}
      onClickCapture={onClickCapture}
      className={`overflow-x-auto hide-scrollbar cursor-grab active:cursor-grabbing select-none ${className}`}
    >
      {children}
    </div>
  );
}
