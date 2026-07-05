"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";

/**
 * Header theme toggle. `next-themes` owns persistence + system-preference
 * detection (`enableSystem` in the root ThemeProvider); this just renders
 * the hexagon reveal animation and tells next-themes what to switch to.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  // resolvedTheme is undefined until after hydration — render a same-sized
  // placeholder so the header doesn't jump/flash an icon for the wrong theme.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className={className} style={{ width: 36, height: 36 }} aria-hidden />;
  }

  return (
    <AnimatedThemeToggler
      variant="hexagon"
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      onThemeChange={setTheme}
      className={className}
      aria-label="Toggle light/dark theme"
    />
  );
}
