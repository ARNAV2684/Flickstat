"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import type { WcChampion } from "@/lib/queries/wc/landing";

/**
 * "Champions" celebration toast — fires once for every visitor after the
 * Final finishes, announcing the winner in THEIR national colours while
 * staying visually a FlickStat card (same dark glass chrome as every other
 * surface — bg-white/[0.018], blurred border — with the champion's colours
 * used the same way nation colours are used everywhere else on the WC side:
 * as an accent wash + confetti palette, not a full re-theme).
 *
 * A floating toast (fixed, high z-index, centered near the top) rather than
 * a full-screen takeover — "small visualization", not a modal you have to
 * dismiss to use the site. Shows once ever per browser (localStorage, no
 * expiry — this is a one-time historic event, not a recurring nudge like
 * the PWA install banner), auto-fades after ~8s, dismissible earlier.
 * prefers-reduced-motion drops the confetti burst and the entrance
 * spring, leaving a plain fade.
 */

const DISMISS_KEY = "flickstat-wc2026-champion-dismissed";
const AUTO_DISMISS_MS = 8000;
const SHOW_DELAY_MS = 500;
const PARTICLE_COUNT = 48;

function isDismissed(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(DISMISS_KEY) === "1";
}

function dismiss() {
  localStorage.setItem(DISMISS_KEY, "1");
}

interface Particle {
  id: number;
  left: number; // percent
  size: number; // px
  color: string;
  delay: number; // s
  duration: number; // s
  rotate: number; // deg, final rotation
  drift: number; // px, horizontal drift while falling
  round: boolean;
}

function useConfetti(colours: string[], enabled: boolean): Particle[] {
  return useMemo(() => {
    if (!enabled) return [];
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      size: 5 + Math.random() * 6,
      color: colours[i % colours.length],
      delay: Math.random() * 0.5,
      duration: 1.8 + Math.random() * 1.4,
      rotate: Math.random() * 720 - 360,
      drift: Math.random() * 60 - 30,
      round: Math.random() > 0.5,
    }));
  }, [colours, enabled]);
}

export function WcChampionCelebration({ champion }: { champion: WcChampion }) {
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const accent = lightenIfVisible(champion.colourPrimary ?? "#AA151B");
  const accentSecondary = champion.colourSecondary
    ? lightenIfVisible(champion.colourSecondary)
    : "#F1BF00";

  const confettiColours = useMemo(
    () => [accent, accentSecondary, "#FFFFFF", accent, accentSecondary],
    [accent, accentSecondary],
  );
  const particles = useConfetti(confettiColours, mounted && !prefersReducedMotion);

  useEffect(() => {
    setMounted(true);
    if (isDismissed()) return;

    const showTimer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    return () => clearTimeout(showTimer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const hideTimer = setTimeout(() => handleDismiss(), AUTO_DISMISS_MS);
    return () => clearTimeout(hideTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleDismiss = () => {
    dismiss();
    setVisible(false);
  };

  if (!mounted) return null;

  return (
    <AnimatePresence>
      {visible && (
        <div
          key="wc-champion-toast"
          className="fixed top-4 inset-x-3 z-[70] flex justify-center md:top-6 md:inset-x-auto md:left-1/2 md:-translate-x-1/2"
        >
          <div className="relative w-full max-w-md">
            {/* Confetti burst — contained above/around the card, not full-viewport */}
            {particles.length > 0 && (
              <div
                aria-hidden
                className="pointer-events-none absolute -top-6 left-0 right-0 h-24 overflow-visible"
              >
                {particles.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ y: -10, x: 0, opacity: 1, rotate: 0 }}
                    animate={{ y: 220, x: p.drift, opacity: 0, rotate: p.rotate }}
                    transition={{
                      duration: p.duration,
                      delay: p.delay,
                      ease: "easeIn",
                    }}
                    style={{
                      position: "absolute",
                      left: `${p.left}%`,
                      top: 0,
                      width: p.size,
                      height: p.size,
                      background: p.color,
                      borderRadius: p.round ? "9999px" : "2px",
                    }}
                  />
                ))}
              </div>
            )}

            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -16, scale: 0.96 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -12, scale: 0.98 }
              }
              transition={{ type: "spring", stiffness: 300, damping: 26 }}
              className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418]/95 shadow-2xl shadow-black/40 backdrop-blur-xl"
            >
              {/* Champion-colour accent wash — same recipe as nation-coloured
                  cards elsewhere on the WC side (low-opacity gradient, not a
                  full re-theme) */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(135deg, ${accent}22 0%, transparent 55%, ${accentSecondary}18 100%)`,
                }}
              />
              <div
                aria-hidden
                className="absolute top-0 left-0 right-0 h-[2px]"
                style={{
                  background: `linear-gradient(90deg, ${accent}, ${accentSecondary}, ${accent})`,
                }}
              />

              <div className="relative flex items-start gap-3 px-4 py-4">
                {champion.badgeUrl ? (
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03]">
                    <Image
                      src={champion.badgeUrl}
                      alt=""
                      fill
                      sizes="48px"
                      className="object-contain p-1.5"
                    />
                  </div>
                ) : (
                  <div
                    className="h-12 w-12 shrink-0 rounded-xl"
                    style={{ background: `linear-gradient(135deg, ${accent}, ${accentSecondary})` }}
                  />
                )}

                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
                    World Cup 2026 Final
                  </p>
                  <p className="mt-0.5 text-[16px] font-black leading-tight text-text-primary/95">
                    {champion.countryName} are champions
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-text-primary/50">
                    Beat {champion.runnerUpName} {champion.scoreLine}
                    {champion.decidedBy !== "regulation" ? " in extra time" : ""} ·{" "}
                    {champion.titleCount === 1
                      ? "1st World Cup title"
                      : `${champion.titleCount}${ordinalSuffix(champion.titleCount)} World Cup title`}
                  </p>
                </div>

                <button
                  onClick={handleDismiss}
                  className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-text-primary/30 transition-colors hover:bg-white/[0.06] hover:text-text-primary/60"
                  aria-label="Dismiss"
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <line x1="3" y1="3" x2="11" y2="11" />
                    <line x1="11" y1="3" x2="3" y2="11" />
                  </svg>
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}

function ordinalSuffix(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return "th";
  switch (n % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}
