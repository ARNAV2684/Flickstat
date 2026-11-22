"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Tracks an element's rendered content width. Starts at 0 until the first
 * ResizeObserver callback, so callers should treat 0 as "not measured yet".
 */
export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
