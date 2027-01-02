/**
 * Shared chrome for every server-rendered preview card.
 *
 * WHY THESE ARE RENDERED ON THE SERVER AT ALL. A preview is the thing a group
 * chat shows before anyone taps, so it has to look right on devices we will
 * never see. The saved-PNG path cannot promise that: it rasterises in the
 * reader's own browser, so it depends on their font support and their handling
 * of modern colour functions. These are drawn by us, once, and arrive as a
 * finished image.
 *
 * SATORI IS NOT A BROWSER. `ImageResponse` renders through Satori, which
 * supports a deliberately narrow slice of CSS: flexbox only (no grid), no
 * `oklch()`, no CSS variables, and every element with more than one child needs
 * an explicit `display`. That is why these cards are written in plain inline
 * styles with hex colours instead of reusing the site's components.
 */
import type { ReactNode } from "react";

import { LogoMark } from "@/lib/brand/logo-mark";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** The brand accent, hard-coded because Satori cannot read CSS variables. */
export const BRAND_ACCENT = "#FF4F38";
const CANVAS = "#0a0a0a";

/**
 * NOTE ON TYPOGRAPHY. These cards draw in the system stack, matching the
 * existing player card. Satori needs a real TTF or OTF buffer to use Outfit
 * (it cannot read woff2, which is what `next/font` produces), so putting the
 * brand face on these requires committing a font file to the repo. Worth
 * doing, deliberately not smuggled in here.
 */
const FONT_STACK = "system-ui, -apple-system, sans-serif";

interface OgFrameProps {
  /** Usually a club colour. Tints the corner glow and the bottom rule. */
  accent: string;
  /** Small mono caps label next to the wordmark, e.g. a competition. */
  eyebrow?: string;
  children: ReactNode;
}

export function OgFrame({ accent, eyebrow, children }: OgFrameProps) {
  return (
    <div
      style={{
        width: `${OG_WIDTH}px`,
        height: `${OG_HEIGHT}px`,
        display: "flex",
        flexDirection: "column",
        background: CANVAS,
        fontFamily: FONT_STACK,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: `linear-gradient(135deg, ${accent}30 0%, transparent 50%)`,
        }}
      />

      <div
        style={{
          position: "absolute",
          top: "24px",
          left: "24px",
          right: "24px",
          bottom: "24px",
          borderRadius: "24px",
          border: "1px solid rgba(255,255,255,0.06)",
          background: "rgba(255,255,255,0.018)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", flex: 1, minHeight: 0 }}>{children}</div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 56px 20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <div style={{ display: "flex", marginRight: "4px" }}>
              <LogoMark width={34} />
            </div>
            <span style={{ fontSize: "16px", fontWeight: 800, color: BRAND_ACCENT }}>flick</span>
            <span style={{ fontSize: "16px", fontWeight: 800, color: "rgba(255,255,255,0.85)" }}>stat</span>
            {eyebrow ? (
              <span
                style={{
                  fontSize: "11px",
                  color: "rgba(255,255,255,0.28)",
                  marginLeft: "8px",
                  fontFamily: "ui-monospace, monospace",
                  letterSpacing: "2px",
                  textTransform: "uppercase",
                }}
              >
                {eyebrow}
              </span>
            ) : null}
          </div>
          <span style={{ fontSize: "13px", color: "rgba(255,255,255,0.2)" }}>flickstat.com</span>
        </div>

        <div
          style={{
            height: "3px",
            background: `linear-gradient(90deg, transparent, ${accent}50, transparent)`,
          }}
        />
      </div>
    </div>
  );
}
