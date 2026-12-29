"use client";

import { useEffect } from "react";

/**
 * Marks the page ready for the PNG renderer (app/api/v1/[viz]/[slug]).
 *
 * Rendered after the card, so its effect runs after the card's own (React
 * runs sibling effects in order): by then the heatmap's canvas is painted.
 * Two animation frames more let layout settle; the renderer then waits for
 * images itself.
 */
export function VizReady() {
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        document.documentElement.dataset.vizReady = "1";
      });
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  return null;
}
