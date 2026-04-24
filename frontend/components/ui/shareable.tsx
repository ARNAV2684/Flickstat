"use client";

/**
 * Shareable — wraps any visualization component and adds share/save capability.
 *
 * Design:
 *   - Captures the DOM subtree as a PNG at 3× pixel ratio via html-to-image.
 *     Because we're capturing the live DOM, whatever filters/toggles/state the
 *     user has applied on-screen are reflected in the exported image. This was
 *     the deciding factor for client-side capture vs server-side rendering:
 *     no need to encode filter state into URLs or maintain a parallel
 *     server-side renderer.
 *
 *   - Watermark: a bottom-right "flickstat.com" in the brand wordmark style
 *     (flick in accent, stat + .com in white, Outfit font-black). Lives
 *     permanently on the on-screen component too — matches the pattern from
 *     stat-card's footer watermark.
 *
 *   - Export-only context header: appears at the top of the captured image
 *     with match/player context (e.g. "Man Utd 2-1 Arsenal · Sun 19 Apr").
 *     Hidden on-screen because the surrounding page already tells the user
 *     what they're looking at — but once the image is shared to WhatsApp,
 *     the context must travel with the viz.
 *
 *   - Share flow prefers the Web Share API with a File payload (pops the
 *     native share sheet on iOS/Android — user picks WhatsApp/Insta/Twitter).
 *     Falls back to plain PNG download on desktop or when canShare rejects.
 */

import { useRef, useState } from "react";
import { toPng } from "html-to-image";

interface ShareableProps {
  /** File name base when downloaded (no extension). */
  filename: string;
  /**
   * Shown only on the exported image, not on-screen. Should be compact,
   * single-line context: team names, date, score.
   */
  exportContext?: React.ReactNode;
  /** Passed to the native share sheet title field. Defaults to "FlickStat". */
  shareTitle?: string;
  /**
   * Background colour the exported PNG uses behind any area not covered
   * by the child (gap above an h2 label, reserved strip below the card,
   * etc). Default "#1A1819" matches the page background — correct when
   * wrapping viz that sit directly on the page (match page ShotMap).
   * Pass "#0a0a0a" (or whatever the child's own card bg is) when the
   * wrapped viz has its own distinct dark card, so the exported image
   * reads as one uniform block instead of a light frame around a dark
   * card. E.g. player page PassMap / ShotMapFull use "#0a0a0a".
   */
  bgColor?: string;
  /**
   * Extra Tailwind classes merged onto the outer wrapper. Useful when the
   * wrapped child applies its own max-width (e.g. RadarChart's
   * `lg:max-w-md`) and we need Shareable's wrapper to match — otherwise
   * the wrapper stretches full container width, the share button sits
   * far from the card, and html-to-image captures a landscape frame
   * with a big empty region. Pass the same width constraint here.
   */
  className?: string;
  children: React.ReactNode;
}

export function Shareable({
  filename,
  exportContext,
  shareTitle = "FlickStat",
  bgColor = "#1A1819",
  className,
  children,
}: ShareableProps) {
  const captureRef = useRef<HTMLDivElement>(null);
  // `capturing` toggles export-only UI (context header shown, share button hidden).
  // Two requestAnimationFrame cycles after flipping it, we snapshot the DOM.
  const [capturing, setCapturing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleShare() {
    const node = captureRef.current;
    if (!node || busy) return;

    setBusy(true);
    setCapturing(true);

    // <select> swap state — tracked outside the try so `finally` can always
    // restore the live DOM even if capture throws. See swapSelectsToDivs.
    let selectSwaps: SelectSwap[] = [];

    try {
      // Wait two animation frames so React commits the capturing state and
      // the browser paints the export-only context header before we snapshot.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );

      // <select> capture fix.
      //
      // html-to-image serializes native <select> elements with their OS
      // default appearance — a light grey / white box — ignoring our
      // `appearance-none` + dark Tailwind background. So exported PNGs
      // of the X/Y axis dropdowns on the player-comparison scatters
      // came out with jarring white boxes.
      //
      // Fix: before capture, walk the subtree, replace each <select>
      // with a plain <div> carrying the same className and showing the
      // currently-selected option's text. After capture, restore in
      // `finally`. The live <select> keeps its React state + event
      // bindings — it's just hidden for two frames while the capture
      // runs. Two-frame RAF wait below ensures the replacement paints.
      selectSwaps = swapSelectsToDivs(node);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );

      // Narrow-device capture width fix.
      //
      // html-to-image clones the node and renders it at its current
      // on-screen width. Android phones tend to be ~360px wide — 30-50px
      // narrower than iPhones — and at that width the export-context
      // header (uppercase, tracking-widest) wraps to multiple lines
      // awkwardly, and some viz content gets cramped against the share
      // button / watermark.
      //
      // Fix: if the live node is narrower than MIN_CAPTURE_WIDTH, tell
      // html-to-image to render the clone at that width. `style` is
      // applied to the detached clone only — the live DOM on-screen is
      // untouched. Desktop viewports and most iPhones are already above
      // the threshold so this branch is skipped and capture behaviour
      // is pixel-identical to before.
      const MIN_CAPTURE_WIDTH = 420;
      const actualWidth = node.offsetWidth;
      const needsWiden = actualWidth > 0 && actualWidth < MIN_CAPTURE_WIDTH;

      const dataUrl = await toPng(node, {
        pixelRatio: 3,
        // NOTE: no `cacheBust: true`. That option appends a random query
        // param to every image URL to force re-fetch, but it mangles
        // Next.js `/_next/image?url=...` optimized URLs — the optimizer
        // either fails or returns a stale cached response, resulting in
        // wrong photos (observed: every stat card exported with the same
        // Arsenal player's photo). Supabase Storage URLs don't change so
        // cache-busting is unnecessary here anyway.
        backgroundColor: bgColor,
        ...(needsWiden && {
          width: MIN_CAPTURE_WIDTH,
          style: { width: `${MIN_CAPTURE_WIDTH}px` },
        }),
      });

      // Convert to a File so navigator.share can attach it as an actual image
      // on the share sheet (not just a text/url share).
      const blob = await fetch(dataUrl).then((r) => r.blob());
      const file = new File([blob], `${filename}.png`, { type: "image/png" });

      // Route to native share only on touch-primary devices (phones/tablets).
      // Desktop Chrome also supports navigator.share + canShare with files,
      // but on laptops the user expects a plain download — popping the
      // Windows/macOS share sheet feels out of place. matchMedia("(pointer:
      // coarse)") matches touch-primary UIs: true on iOS/Android, false on
      // laptops (even touchscreen laptops default to fine pointer in desktop
      // mode).
      const isTouchPrimary =
        typeof window !== "undefined" &&
        window.matchMedia?.("(pointer: coarse)").matches;

      const canNativeShare =
        isTouchPrimary &&
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });

      if (canNativeShare) {
        try {
          await navigator.share({ files: [file], title: shareTitle });
        } catch (err) {
          // AbortError = user dismissed the sheet. Anything else = fall back
          // to download so the user at least ends up with the image.
          if ((err as DOMException)?.name !== "AbortError") {
            downloadDataUrl(dataUrl, `${filename}.png`);
          }
        }
      } else {
        downloadDataUrl(dataUrl, `${filename}.png`);
      }
    } catch (err) {
      // Capture failure — log and let the user try again rather than throwing.
      console.error("[Shareable] capture failed:", err);
    } finally {
      // Restore <select> elements first — before state flush — so the UI
      // returns to its interactive form regardless of capture success.
      restoreSelects(selectSwaps);
      setCapturing(false);
      setBusy(false);
    }
  }

  return (
    // Wrapper is flush to the child — no reserved strip. The share button
    // sits at the child's natural bottom-right so it reads as part of the
    // viz, not floating below it. Wrapped viz components are individually
    // responsible for reserving bottom-right padding / pr-10 on their
    // bottom row so the button doesn't collide with legends / indicators
    // / match chips.
    //
    // h-fit: when this wrapper is a grid item (e.g. the player page's
    // `grid grid-cols-2 gap-6`), CSS grid defaults to stretching all
    // items to the tallest sibling's height. Without h-fit, a shorter
    // viz's wrapper gets stretched down, and the absolute-positioned
    // button ends up floating 100+px below the actual card. h-fit forces
    // the wrapper to hug its content regardless of grid context.
    <div ref={captureRef} className={`relative h-fit${className ? ` ${className}` : ""}`}>
      {/* Export-only context header. Styled to match the viz's own title
          typography (`text-text-muted text-[10px] uppercase tracking-widest
          font-semibold` — same as the "SHOT MAP" / "PASS MAP" h2 above each
          wrapped component) so the two read as a single label block rather
          than clashing fonts. Rendered only during capture. */}
      {capturing && exportContext && (
        // No horizontal padding — aligns flush-left with the wrapped viz's
        // own "PASS MAP" / "SHOT MAP" h2 below, which starts at x=0 of the
        // outer wrapper. Any left padding here would visibly offset the
        // context line from the viz title.
        <div className="mb-2 text-text-muted text-[10px] uppercase tracking-widest font-semibold flex items-center gap-1.5 flex-wrap">
          {exportContext}
        </div>
      )}

      {children}

      {/* Bottom strip — hosts either the share button (on-screen) or the
          watermark (on export). Lives in the pb-9 reserved space so it
          never overlaps the wrapped viz. */}

      {/* flickstat.com watermark — export-only. Uses the brand-footer
          typography (Outfit font-black tracking-tight, flick accent + stat
          white) with `.com` appended in white. */}
      {capturing && (
        // Watermark sits at bottom-LEFT of the captured image, not bottom-
        // right. The share button lives at bottom-right on-screen, which is
        // where most wrapped viz also put subtle UI (the "Attack →"
        // direction indicator on player shot/pass maps). During export the
        // share button is hidden and the watermark takes its place, but a
        // ~100px-wide wordmark would collide horizontally with the "Attack
        // →" text. Putting the watermark at bottom-left keeps that corner
        // — empty on every wrapped viz — clean and avoids the clash.
        <div className="absolute bottom-5 left-5 flex items-center pointer-events-none select-none z-10">
          <span className="text-[#FF4F38] font-black tracking-tight text-[13px] leading-none">
            flick
          </span>
          <span className="text-white font-black tracking-tight text-[13px] leading-none -ml-[2px]">
            stat
          </span>
          <span className="text-white font-black tracking-tight text-[13px] leading-none">
            .com
          </span>
        </div>
      )}

      {/* Share button — absolute bottom-right of the wrapped viz, inset a
          bit so it reads as part of the card. Hidden during capture so the
          exported image is clean; watermark occupies the same region. */}
      {!capturing && (
        <button
          type="button"
          onClick={handleShare}
          disabled={busy}
          aria-label="Share as image"
          className="absolute bottom-3 right-3 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 border border-white/10 hover:border-white/20 flex items-center justify-center text-white/65 hover:text-white transition-colors backdrop-blur-sm disabled:opacity-40 disabled:cursor-wait"
        >
          {busy ? (
            <svg width="14" height="14" viewBox="0 0 24 24" className="animate-spin">
              <circle
                cx="12"
                cy="12"
                r="10"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="30 30"
                strokeLinecap="round"
                opacity="0.6"
              />
            </svg>
          ) : (
            <ShareIcon />
          )}
        </button>
      )}
    </div>
  );
}

function ShareIcon() {
  // Classic "upload/share" glyph — arrow out of a tray. Matches iOS share
  // metaphor so the affordance is legible on mobile.
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function downloadDataUrl(dataUrl: string, name: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ══════════════════════════════════════════════════════════════════════
   <select> capture helpers

   Native <select> elements serialize badly through html-to-image —
   they fall back to OS default chrome (light grey / white box) even
   when styled with `appearance-none` + a dark background. This pair
   of helpers swaps each <select> for a matching <div> during capture
   and restores the live element afterwards. The <select>'s React
   state + event bindings are preserved (the DOM node is only hidden,
   not detached) so it stays fully interactive once the capture ends.
   ══════════════════════════════════════════════════════════════════════ */

interface SelectSwap {
  select: HTMLSelectElement;
  div: HTMLDivElement;
  originalDisplay: string;
}

function swapSelectsToDivs(root: HTMLElement): SelectSwap[] {
  const swaps: SelectSwap[] = [];
  const selects = Array.from(root.querySelectorAll("select"));

  for (const select of selects) {
    const selectedText = select.options[select.selectedIndex]?.text ?? "";

    const div = document.createElement("div");
    // Copy Tailwind classes so the replacement inherits dimensions,
    // padding, border, and typography from the original <select>.
    div.className = select.className;
    // Preserve inline styles too (the scatters set backgroundImage
    // to draw a custom dropdown arrow — we explicitly strip that
    // since there's no select to drop-down any more).
    const inlineStyle = select.getAttribute("style") ?? "";
    div.setAttribute("style", inlineStyle);
    div.style.backgroundImage = "none";
    // Force flex layout for consistent vertical centering of the
    // text regardless of what Tailwind classes the select had.
    div.style.display = "flex";
    div.style.alignItems = "center";
    div.textContent = selectedText;

    select.parentNode?.insertBefore(div, select);
    const originalDisplay = select.style.display;
    select.style.display = "none";

    swaps.push({ select, div, originalDisplay });
  }

  return swaps;
}

function restoreSelects(swaps: SelectSwap[]) {
  for (const { select, div, originalDisplay } of swaps) {
    select.style.display = originalDisplay;
    div.parentNode?.removeChild(div);
  }
}
