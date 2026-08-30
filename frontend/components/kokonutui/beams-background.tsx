"use client";

/**
 * @author: @dorianbaffier
 * @description: Beams Background
 * @version: 1.0.0
 * @date: 2025-06-26
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 *
 * FlickStat changes to the upstream component:
 *  - Beams carry an explicit RGB colour instead of a position on a hardcoded
 *    HSL blue band, so a page can theme them to a competition's brand palette
 *    (see app/fpl/page.tsx, which passes the Premier League colours). The
 *    defaults sample the original band, so an un-themed <BeamsBackground />
 *    still looks like upstream's.
 *  - `children` is rendered. Upstream declared the prop but drew a hardcoded
 *    "Beams / Background" heading instead, so the component could only ever
 *    be its own demo.
 *  - Canvas geometry is in CSS pixels. Upstream seeded beam x/y/length from
 *    `canvas.width`/`canvas.height`, which are DEVICE pixels, while drawing
 *    happens post-`ctx.scale(dpr, dpr)` in CSS pixels — on any 2x display
 *    that scattered most beams off the right edge. The transform is now set
 *    absolutely rather than multiplied, too; `scale()` compounds, so every
 *    resize used to shrink the scene further.
 *  - prefers-reduced-motion draws a single static frame instead of running
 *    the rAF loop, matching the suppression rules in app/globals.css.
 */

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface AnimatedGradientBackgroundProps {
  className?: string;
  children?: React.ReactNode;
  intensity?: "subtle" | "medium" | "strong";
  /**
   * Beam colours as hex strings, cycled across the beams so each one is
   * evenly represented. Pass the light-theme set here and the dark-theme set
   * as `colorsDark` — a palette that reads on #FAF8F5 rarely reads on
   * #1A1819. Swaps live when the theme toggles, no remount.
   */
  colors?: string[];
  colorsDark?: string[];
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Beam {
  x: number;
  y: number;
  width: number;
  length: number;
  angle: number;
  speed: number;
  opacity: number;
  color: Rgb;
  pulse: number;
  pulseSpeed: number;
}

/**
 * Upstream's blue band, sampled. Light was hsl(210–260, 75%, 45%) and dark
 * hsl(190–260, 85%, 65%); these are those same sweeps as fixed stops, which
 * is what the colour cycling wants.
 */
const DEFAULT_COLORS = ["#1D73C9", "#1D2BC9", "#391DC9", "#561DC9"];
const DEFAULT_COLORS_DARK = ["#5AD8F2", "#5A99F2", "#5A5AF2", "#8C5AF2"];

function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = Number.parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Module scope: a constant lookup, so the draw effect isn't chasing a new
    object identity every render. */
const OPACITY_MAP = {
  subtle: 0.7,
  medium: 0.85,
  strong: 1,
} as const;

function createBeam(width: number, height: number, color: Rgb): Beam {
  const angle = -35 + Math.random() * 10;

  return {
    x: Math.random() * width * 1.5 - width * 0.25,
    y: Math.random() * height * 1.5 - height * 0.25,
    width: 30 + Math.random() * 60,
    length: height * 2.5,
    angle,
    speed: 0.6 + Math.random() * 1.2,
    opacity: 0.12 + Math.random() * 0.16,
    color,
    pulse: Math.random() * Math.PI * 2,
    pulseSpeed: 0.02 + Math.random() * 0.03,
  };
}

export default function BeamsBackground({
  className,
  children,
  intensity = "strong",
  colors = DEFAULT_COLORS,
  colorsDark = DEFAULT_COLORS_DARK,
}: AnimatedGradientBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const beamsRef = useRef<Beam[]>([]);
  const animationFrameRef = useRef<number>(0);
  const MINIMUM_BEAMS = 20;
  const isDarkModeRef = useRef<boolean>(false);
  /** CSS-pixel size of the canvas — what every beam coordinate is measured in. */
  const sizeRef = useRef({ width: 0, height: 0 });

  /**
   * Palettes live in a ref so a caller passing array literals (a new identity
   * every render) doesn't tear down and reseed the whole animation.
   */
  const paletteRef = useRef({
    light: colors.map(hexToRgb),
    dark: colorsDark.map(hexToRgb),
  });
  const lightKey = colors.join();
  const darkKey = colorsDark.join();
  useEffect(() => {
    paletteRef.current = {
      light: colors.map(hexToRgb),
      dark: colorsDark.map(hexToRgb),
    };
    // Keyed on the joined strings rather than the array identities: callers
    // naturally pass literals, and re-running on identity would thrash.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightKey, darkKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    /** Current theme's palette, read fresh on every use so the toggle is live. */
    const palette = () =>
      isDarkModeRef.current ? paletteRef.current.dark : paletteRef.current.light;
    const colorAt = (index: number) => {
      const p = palette();
      return p[index % p.length] ?? { r: 255, g: 255, b: 255 };
    };

    // Check for dark mode
    const updateDarkMode = () => {
      const next = document.documentElement.classList.contains("dark");
      if (next === isDarkModeRef.current) return;
      isDarkModeRef.current = next;
      // Recolour in place rather than reseeding — the beams keep their
      // positions, so a theme toggle cross-fades instead of restarting.
      beamsRef.current.forEach((beam, index) => {
        beam.color = colorAt(index);
      });
    };

    const observer = new MutationObserver(updateDarkMode);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    isDarkModeRef.current = document.documentElement.classList.contains("dark");

    const updateCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const cssWidth = window.innerWidth;
      const cssHeight = window.innerHeight;

      canvas.width = cssWidth * dpr;
      canvas.height = cssHeight * dpr;
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
      // setTransform, not scale — scale() multiplies onto whatever is already
      // there, so repeated resizes would compound the dpr factor.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { width: cssWidth, height: cssHeight };

      const totalBeams = MINIMUM_BEAMS * 1.5;
      beamsRef.current = Array.from({ length: totalBeams }, (_, index) =>
        createBeam(cssWidth, cssHeight, colorAt(index))
      );
    };

    updateCanvasSize();
    window.addEventListener("resize", updateCanvasSize);

    function resetBeam(beam: Beam, index: number) {
      const { width, height } = sizeRef.current;

      const column = index % 3;
      const spacing = width / 3;

      beam.y = height + 100;
      beam.x =
        column * spacing + spacing / 2 + (Math.random() - 0.5) * spacing * 0.5;
      beam.width = 100 + Math.random() * 100;
      beam.speed = 0.5 + Math.random() * 0.4;
      beam.color = colorAt(index);
      beam.opacity = 0.2 + Math.random() * 0.1;
      return beam;
    }

    function drawBeam(ctx: CanvasRenderingContext2D, beam: Beam) {
      ctx.save();
      ctx.translate(beam.x, beam.y);
      ctx.rotate((beam.angle * Math.PI) / 180);

      const pulsingOpacity =
        beam.opacity *
        (0.8 + Math.sin(beam.pulse) * 0.2) *
        OPACITY_MAP[intensity];

      const gradient = ctx.createLinearGradient(0, 0, 0, beam.length);
      const { r, g, b } = beam.color;
      const rgba = (a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;

      gradient.addColorStop(0, rgba(0));
      gradient.addColorStop(0.1, rgba(pulsingOpacity * 0.5));
      gradient.addColorStop(0.4, rgba(pulsingOpacity));
      gradient.addColorStop(0.6, rgba(pulsingOpacity));
      gradient.addColorStop(0.9, rgba(pulsingOpacity * 0.5));
      gradient.addColorStop(1, rgba(0));

      ctx.fillStyle = gradient;
      ctx.fillRect(-beam.width / 2, 0, beam.width, beam.length);
      ctx.restore();
    }

    function render() {
      if (!(canvas && ctx)) return;
      const { width, height } = sizeRef.current;
      ctx.clearRect(0, 0, width, height);
      ctx.filter = "blur(35px)";
      beamsRef.current.forEach((beam) => drawBeam(ctx, beam));
    }

    function animate() {
      if (!(canvas && ctx)) return;
      const { width, height } = sizeRef.current;

      ctx.clearRect(0, 0, width, height);
      ctx.filter = "blur(35px)";

      beamsRef.current.forEach((beam, index) => {
        beam.y -= beam.speed;
        beam.pulse += beam.pulseSpeed;

        // Reset beam when it goes off screen
        if (beam.y + beam.length < -100) {
          resetBeam(beam, index);
        }

        drawBeam(ctx, beam);
      });

      animationFrameRef.current = requestAnimationFrame(animate);
    }

    // Drifting beams are decorative. Reduced-motion visitors get the same
    // composition, held still.
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduceMotion) {
      render();
    } else {
      animate();
    }

    return () => {
      window.removeEventListener("resize", updateCanvasSize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      observer.disconnect();
    };
  }, [intensity]);

  return (
    <div
      className={cn(
        "relative min-h-screen w-full overflow-hidden bg-neutral-100 dark:bg-neutral-950",
        className
      )}
    >
      <canvas
        className="absolute inset-0"
        ref={canvasRef}
        style={{ filter: "blur(15px)" }}
      />

      <motion.div
        animate={{
          opacity: [0.05, 0.15, 0.05],
        }}
        className="absolute inset-0 bg-neutral-900/5 dark:bg-neutral-950/5"
        style={{
          backdropFilter: "blur(50px)",
        }}
        transition={{
          duration: 10,
          ease: "easeInOut",
          repeat: Number.POSITIVE_INFINITY,
        }}
      />

      {/* min-h:inherit, not another min-h-screen — the content well should be
          exactly as tall as whatever height the caller gave the wrapper, so
          overriding `min-h-screen` above (for a page that sits under the
          sticky header) doesn't leave the children in a taller box. */}
      <div className="relative z-10 flex min-h-[inherit] w-full items-center justify-center">
        {children}
      </div>
    </div>
  );
}
