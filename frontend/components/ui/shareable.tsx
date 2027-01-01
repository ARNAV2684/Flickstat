"use client";

/**
 * Shareable — wraps any visualization component and adds share/save capability.
 *
 * Design:
 *   - Captures an OFF-SCREEN CLONE of the DOM subtree. The live on-screen
 *     viz is never mutated, never re-rendered, never "flashes" with an
 *     export-only watermark or context header. The user sees the share
 *     sheet / download fire with no visible change to the page.
 *
 *     Rationale: previously we flipped a `capturing` React state, which
 *     briefly rendered the watermark + context header inline before
 *     html-to-image snapshotted. That flash was visible to users on slow
 *     devices and felt like a bug. Cloning off-screen removes that
 *     entirely — the live subtree is pixel-stable across the share.
 *
 *   - Images in the clone are inlined as data: URIs BEFORE html-to-image
 *     serializes. This sidesteps every canvas-taint / CORS-cache quirk
 *     across Android Chrome, iOS Safari, WebKit WebViews, and desktop
 *     browsers — because a data: URI is same-origin by definition, the
 *     canvas is never tainted regardless of how the image was originally
 *     fetched. iOS Safari in particular had stricter CORS-cache behaviour
 *     than Chrome and was dropping player photos / team badges even when
 *     `crossOrigin="anonymous"` + `unoptimized` were set on the live <img>.
 *     Pre-inlining bypasses that whole category of bug.
 *
 *   - Watermark: bottom-left, the mark and "flickstat.com" in the wordmark
 *     style (flick in accent, stat + .com in white). Injected into the
 *     clone only — never lives in the on-screen DOM.
 *
 *   - Export-only context header: prepended to the clone with match/player
 *     context (e.g. "Man Utd 2-1 Arsenal · Sun 19 Apr"). Rendered from the
 *     React `exportContext` prop via `renderToStaticMarkup`.
 *
 *   - Share flow prefers the Web Share API with a File payload (pops the
 *     native share sheet on iOS/Android — user picks WhatsApp/Insta/Twitter).
 *     Falls back to plain PNG download on desktop or when canShare rejects.
 */

import { useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { toPng } from "html-to-image";

import { Download, Share2, Link2 } from "lucide-react";

import { LogoMark } from "@/lib/brand/logo-mark";
import { cardUrl, shareLink } from "@/lib/utils/share";

interface ShareableProps {
  /**
   * Makes this card ADDRESSABLE: it becomes the anchor for `?v=<id>`, so a
   * link can point at this card rather than the top of the page, and the
   * share button offers "Send link" as its primary action.
   *
   * Omit it and the button keeps its original single action (save the image),
   * which is what every call site that has not been given an id yet relies on.
   * Ids must be unique within a page and are part of shared URLs, so treat a
   * rename as a broken link: "shotmap", "passmap", "momentum".
   */
  id?: string;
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

// Narrow-device capture width. Android phones are ~360px; at that width
// the export-context header (uppercase, tracking-widest) wraps awkwardly
// and the viz feels cramped against the watermark. We render the clone
// at this minimum instead.
const MIN_CAPTURE_WIDTH = 420;

export function Shareable({
  id,
  filename,
  exportContext,
  shareTitle = "FlickStat",
  bgColor = "#1A1819",
  className,
  children,
}: ShareableProps) {
  const captureRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Dismiss the menu on an outside press or Escape. `pointerdown` rather than
  // `click` so a tap that lands on the page behind the menu closes it without
  // also activating whatever it landed on.
  useEffect(() => {
    if (!menuOpen) return;

    function onPointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  /**
   * THE LINK PATH, AND WHY IT IS FIRST.
   *
   * A link is the thing that survives the trip. The PNG below is rendered by
   * the reader's own browser, so it depends on their fonts and their support
   * for modern colour functions, and it degrades differently on every device.
   * A link arrives intact, unfurls as a server-rendered preview, and lands the
   * recipient on this exact card. It is also alive: they can carry on into the
   * rest of the page.
   *
   * `shareLink` is called with no `await` ahead of it, because iOS revokes the
   * user-gesture privilege across an await boundary and then refuses the sheet.
   */
  async function handleSendLink() {
    setMenuOpen(false);
    const outcome = await shareLink({
      url: cardUrl(id),
      title: shareTitle,
    });

    // Only the clipboard branch needs feedback. The native sheet is its own
    // confirmation, and a dismissed sheet was a decision, not a failure.
    if (outcome === "copied") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleSaveImage() {
    const source = captureRef.current;
    if (!source || busy) return;
    setBusy(true);

    let offscreen: HTMLElement | null = null;
    try {
      const sourceWidth = source.offsetWidth;
      const captureWidth = Math.max(sourceWidth || 0, MIN_CAPTURE_WIDTH);

      const built = buildCaptureClone(source, {
        width: captureWidth,
        exportContext,
      });
      offscreen = built.wrapper;
      const clone = built.clone;
      document.body.appendChild(offscreen);

      // Two animation frames so the clone's layout settles before we read
      // image src / swap selects.
      await nextFrames(2);

      // Inline images as data URIs. This is the iOS/cross-browser fix —
      // with data: URIs the canvas cannot be tainted.
      await inlineImages(clone);

      // Replace native <select> with a styled <div> showing the current
      // value. html-to-image otherwise renders <select> with OS default
      // chrome (white/grey box) regardless of Tailwind styling.
      swapSelectsForText(source, clone);

      // One more frame so the modified clone is painted.
      await nextFrames(1);

      const dataUrl = await toPng(clone, {
        pixelRatio: 3,
        // NOTE: no `cacheBust: true`. That option appends a random query
        // param to image URLs and mangles Next.js /_next/image URLs — but
        // we've already converted all images to data: URIs above, so the
        // option is moot AND skipping it avoids any edge case.
        backgroundColor: bgColor,
        width: captureWidth,
      });

      // Convert to a File so navigator.share can attach it as an actual image
      // on the share sheet (not just a text/url share).
      const blob = await fetch(dataUrl).then((r) => r.blob());
      const file = new File([blob], `${filename}.png`, { type: "image/png" });

      // Route to native share only on touch-primary devices (phones/tablets).
      // Desktop Chrome also supports navigator.share, but on laptops the user
      // expects a plain download — popping the Windows/macOS share sheet feels
      // out of place. matchMedia("(pointer: coarse)") matches touch-primary
      // UIs: true on iOS/Android, false on laptops.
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
      if (offscreen?.parentNode) {
        offscreen.parentNode.removeChild(offscreen);
      }
      setBusy(false);
    }
  }

  // INSIDE THE CARD'S BOTTOM-RIGHT CORNER. The wrapper hugs its child, so this
  // sits within the card's own perimeter rather than floating in the gap below
  // it. What it does NOT do is make room for itself: cards that run content to
  // their bottom edge (the grade card's three-line explanation, the shot map's
  // axis labels) need a `pb-*` of their own, which is why they carry one.
  const buttonClasses =
    "absolute bottom-3 right-3 z-20 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 border border-text-primary/10 hover:border-text-primary/20 flex items-center justify-center text-text-primary/65 hover:text-text-primary transition-colors backdrop-blur-sm disabled:opacity-40 disabled:cursor-wait";

  // THE SCROLL MARGIN IS COMPUTED FROM THE HEADER'S OWN TOKENS rather than a
  // measured height, because the sticky wrapper in `app/layout.tsx` holds the
  // ticker and the header together and the ticker collapses to nothing when
  // there are no fixtures. A margin tuned to today's empty ticker would tuck
  // this card under the bar on the day one returns. Same expression, and same
  // reasoning, as `replacements-section.tsx`.
  const anchorClasses = id
    ? " scroll-mt-[calc(var(--spacing-wc-ticker)+var(--spacing-header-desktop)+1rem)]"
    : "";

  return (
    // h-fit: when this wrapper is a grid item (e.g. the player page's
    // `grid grid-cols-2 gap-6`), CSS grid defaults to stretching all
    // items to the tallest sibling's height. Without h-fit, a shorter
    // viz's wrapper gets stretched down, and the absolute-positioned
    // button ends up floating 100+px below the actual card.
    <div
      ref={captureRef}
      id={id}
      className={`relative h-fit${anchorClasses}${className ? ` ${className}` : ""}`}
    >
      {children}

      {id ? (
        // An addressable card gets both actions. A TAP TARGET, NOT A
        // LONG-PRESS: long-press collides with iOS text selection and its
        // native context menu, and has no equivalent on a laptop at all.
        <div ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            disabled={busy}
            aria-label="Share this card"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            data-shareable-share-button
            data-cursor="wrap"
            className={buttonClasses}
          >
            {busy ? <Spinner /> : <ShareIcon />}
          </button>

          {menuOpen ? (
            <div
              role="menu"
              // Anchored to the button and right-aligned so it cannot push
              // past the card's edge on a 360px phone.
              className="absolute bottom-14 right-3 z-30 w-44 overflow-hidden rounded-xl border border-text-primary/10 bg-black/85 backdrop-blur-sm"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleSendLink}
                className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-left text-label-medium text-text-primary hover:bg-text-primary/10"
              >
                <Link2 size={15} strokeWidth={2} aria-hidden="true" />
                Send link
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  void handleSaveImage();
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 border-t border-text-primary/10 px-4 text-left text-label-medium text-text-primary/80 hover:bg-text-primary/10"
              >
                <Download size={15} strokeWidth={2} aria-hidden="true" />
                Save image
              </button>
            </div>
          ) : null}

          {copied ? (
            // The clipboard branch is the only one that needs telling. The
            // native sheet speaks for itself.
            <div className="absolute bottom-14 right-3 z-30 whitespace-nowrap rounded-lg bg-black/85 px-3 py-2 text-body-small text-text-primary backdrop-blur-sm">
              Link copied
            </div>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={handleSaveImage}
          disabled={busy}
          aria-label="Share as image"
          data-shareable-share-button
          data-cursor="wrap"
          className={buttonClasses}
        >
          {busy ? <Spinner /> : <ShareIcon />}
        </button>
      )}
    </div>
  );
}

function Spinner() {
  return (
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
  );
}

function ShareIcon() {
  // THE TRAY-AND-ARROW GLYPH IS GONE ON PURPOSE. It is the iOS share
  // metaphor, and on Android (and on every desktop) the same shape reads as
  // upload or download, which is exactly what this button no longer does now
  // that its first action is sending a link. The three connected nodes are
  // the one share mark both platforms agree on, and nothing else in the UI
  // uses it, so it cannot be confused with the download arrow that appears
  // inside the menu.
  return <Share2 size={15} strokeWidth={2} aria-hidden="true" />;
}

function downloadDataUrl(dataUrl: string, name: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function nextFrames(n: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) resolve();
      else requestAnimationFrame(() => step(remaining - 1));
    };
    step(n);
  });
}

/* ══════════════════════════════════════════════════════════════════════
   Off-screen capture clone

   `buildCaptureClone` takes the live captureRef node and produces an
   off-screen copy that:
     - drops the share button (not part of the export)
     - prepends the export-only context header
     - appends the flickstat.com watermark
     - has its width pinned so html-to-image renders at a predictable
       size even on narrow Android viewports
   The clone lives inside a wrapper pinned off-screen at
   `position:fixed; left:-99999px`. The live DOM is never mutated.
   ══════════════════════════════════════════════════════════════════════ */

interface BuiltClone {
  wrapper: HTMLElement;
  clone: HTMLElement;
}

function buildCaptureClone(
  source: HTMLElement,
  opts: { width: number; exportContext?: React.ReactNode },
): BuiltClone {
  const clone = source.cloneNode(true) as HTMLElement;

  // <canvas> elements don't survive cloneNode — only the attributes
  // copy across, not the pixel buffer. Replace each cloned canvas
  // with an <img> tag holding the source canvas's toDataURL output.
  // Affects the touch heatmap (the only canvas-rendered viz today);
  // SVG-based viz (shot map, pass map, radar, defensive map) clone
  // cleanly without this step.
  inlineCanvasesIntoClone(source, clone);

  // A pinch-zoomed viz exports at 1×: the share image is the whole pitch,
  // not wherever the user happened to be looking. See ui/pinch-zoom.tsx.
  clone.querySelectorAll<HTMLElement>("[data-pinch-zoom-content]").forEach((el) => {
    el.style.transform = "";
    el.style.setProperty("--pz-scale", "1");
  });

  // Drop the share button — it's UI chrome, not part of the export. The
  // watermark below takes its bottom-right spot visually.
  clone
    .querySelectorAll("[data-shareable-share-button]")
    .forEach((el) => el.remove());

  // Marks the clone as the export, so a wrapped viz can drop on-screen-only
  // affordances with `[[data-shareable-capture]_&]:hidden` (or `no-underline`)
  // — the FPL card's "tap any stat" hint and its dotted-underline labels,
  // which promise an interaction a posted image cannot keep.
  clone.setAttribute("data-shareable-capture", "");

  // Prepend export-only context header. The wrapped viz typically has
  // its own title label ("SHOT MAP", "PASS MAP") — this line sits above
  // that, styled to match so the two read as one block.
  if (opts.exportContext) {
    const header = document.createElement("div");
    header.className =
      "mb-2 text-text-muted text-[10px] uppercase tracking-widest font-semibold flex items-center gap-1.5 flex-wrap";
    header.innerHTML = renderToStaticMarkup(<>{opts.exportContext}</>);
    clone.insertBefore(header, clone.firstChild);
  }

  // Append watermark — bottom-left. Bottom-RIGHT is reserved by wrapped
  // viz for things like the "Attack →" direction arrow on player shot/
  // pass maps; a watermark there would collide. Bottom-left is empty on
  // every wrapped viz.
  const watermark = document.createElement("div");
  watermark.className =
    "absolute bottom-5 left-5 flex items-center pointer-events-none select-none z-10";
  watermark.innerHTML =
    '<span class="flex mr-1.5">' +
    renderToStaticMarkup(<LogoMark width={22} />) +
    "</span>" +
    '<span class="text-orange-500 font-black tracking-tight text-[13px] leading-none">flick</span>' +
    '<span class="text-text-primary font-black tracking-tight text-[13px] leading-none -ml-[2px]">stat</span>' +
    '<span class="text-text-primary font-black tracking-tight text-[13px] leading-none">.com</span>';
  clone.appendChild(watermark);

  // Pin the clone's width so html-to-image renders at the right size.
  clone.style.width = `${opts.width}px`;

  // Off-screen wrapper so the clone itself keeps its original
  // `position:relative` semantics (needed for its absolutely-positioned
  // children like the watermark).
  const wrapper = document.createElement("div");
  wrapper.setAttribute("data-shareable-offscreen", "");
  wrapper.style.position = "fixed";
  wrapper.style.top = "0";
  wrapper.style.left = "-99999px";
  wrapper.style.pointerEvents = "none";
  wrapper.style.zIndex = "-1";
  wrapper.appendChild(clone);

  return { wrapper, clone };
}

/* ══════════════════════════════════════════════════════════════════════
   Canvas snapshot — copy painted pixel data from live canvases into
   <img> replacements in the clone.

   Why: cloneNode(true) copies the canvas element's attributes (width,
   height, style) but not its pixel buffer. The cloned canvas is empty
   from html-to-image's point of view, so canvas-rendered viz
   (currently just the touch heatmap) export as blank pitches.

   Fix: read the source canvas via toDataURL() and replace the cloned
   canvas with an <img> at the same position carrying the snapshot.
   The downstream inlineImages() pass treats data: URIs as already
   inlined and lets html-to-image serialize them directly.

   Mapping is index-based: cloneNode preserves DOM order so the i-th
   canvas in the source matches the i-th canvas in the clone. We
   preserve className + inline style + width/height so the replacement
   <img> occupies the exact same layout slot the canvas did.

   Tainted-canvas note: toDataURL() throws SecurityError if any
   cross-origin image was drawn onto the canvas without CORS. The
   touch heatmap is painted with pure JS primitives (no <img>
   sources), so the canvas is never tainted. Wrapped in try/catch
   anyway so a failure on one canvas doesn't take down the whole
   export.
   ══════════════════════════════════════════════════════════════════════ */

function inlineCanvasesIntoClone(
  source: HTMLElement,
  clone: HTMLElement,
): void {
  const sourceCanvases = Array.from(source.querySelectorAll("canvas"));
  const cloneCanvases = Array.from(clone.querySelectorAll("canvas"));

  for (let i = 0; i < cloneCanvases.length; i++) {
    const src = sourceCanvases[i];
    const cln = cloneCanvases[i];
    if (!src || !cln || !cln.parentNode) continue;

    try {
      const dataUrl = src.toDataURL("image/png");
      const img = document.createElement("img");
      img.src = dataUrl;
      img.alt = "";
      // Preserve layout-affecting attributes from the cloned canvas.
      img.className = cln.className;
      const inlineStyle = cln.getAttribute("style");
      if (inlineStyle) img.setAttribute("style", inlineStyle);
      if (cln.width) img.width = cln.width;
      if (cln.height) img.height = cln.height;

      cln.parentNode.replaceChild(img, cln);
    } catch (err) {
      // Tainted canvas (cross-origin source painted without CORS) or
      // some other security/encoding error. Leave the empty cloned
      // canvas in place; html-to-image will render it as blank, same
      // as before this fix landed. Logged so a regression is visible
      // in dev consoles.
      console.error("[Shareable] canvas snapshot failed:", err);
    }
  }
}

/* ══════════════════════════════════════════════════════════════════════
   Image inlining — convert every <img> in the clone to a data: URI

   Why: html-to-image paints each <img> onto a canvas during serialization.
   If the source image is cross-origin and the canvas is "tainted" for
   any reason (missing CORS response header, a cached non-CORS copy, iOS
   Safari's stricter WebKit rules), html-to-image silently drops the
   image from the output. This was the source of the iOS player-photo/
   team-badge dropouts.

   Fix: pre-fetch each image as a Blob, convert to a data: URI, and
   rewrite the clone's <img src>. A data: URI is same-origin by
   definition — the canvas cannot be tainted.

   We rely on the fact that every image fed into a Shareable-wrapped
   viz uses `unoptimized` + points directly at Supabase Storage, which
   sends `Access-Control-Allow-Origin: *`. fetch() succeeds, blob is
   readable, data URI is valid.
   ══════════════════════════════════════════════════════════════════════ */

async function inlineImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  await Promise.all(imgs.map(inlineOneImage));
}

async function inlineOneImage(img: HTMLImageElement): Promise<void> {
  // Prefer currentSrc so we pick whatever variant the browser actually
  // rendered (respects srcset/sizes) — then we rewrite everything to
  // that one resolution.
  const src = img.currentSrc || img.src;
  if (!src) return;
  if (src.startsWith("data:") || src.startsWith("blob:")) return;

  try {
    const resp = await fetch(src, { mode: "cors", credentials: "omit" });
    if (!resp.ok) return;
    const blob = await resp.blob();
    const dataUrl = await blobToDataUrl(blob);
    // Strip attributes that would cause the browser to re-fetch or to
    // ignore our data: URI in favour of an alternate resolution.
    img.removeAttribute("srcset");
    img.removeAttribute("loading");
    img.removeAttribute("crossorigin");
    img.src = dataUrl;
  } catch {
    // Best-effort. If inlining fails for one image, we leave it as-is
    // and let html-to-image fall back to its own fetch path. Worst case
    // we're back to the pre-fix behaviour for that single image.
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/* ══════════════════════════════════════════════════════════════════════
   <select> capture helper

   html-to-image serializes native <select> with OS default chrome (a
   light grey / white box) regardless of CSS styling. In the clone we
   replace each <select> with a plain <div> carrying the same className
   and the currently-selected option's text. The clone is thrown away
   after capture so no restore step is needed.

   Bug fixed here: reading `.selectedIndex` off the CLONED <select> is
   unreliable for a React-controlled select — cloneNode(true) doesn't
   dependably carry over the live `.value`/`.selectedIndex` state React
   set imperatively (as distinct from a literal `selected` attribute on
   an <option>), so the clone can revert toward the initial-render
   selection instead of whatever the user actually has picked. This was
   caught on the WC player-comparison scatter: switching to a different
   preset and sharing still exported the very first preset's axis labels.
   Fix: read the selection from the LIVE source <select> (same index-
   based source->clone mapping already used for canvas snapshotting
   above), not from the clone.
   ══════════════════════════════════════════════════════════════════════ */

function swapSelectsForText(source: HTMLElement, clone: HTMLElement): void {
  const sourceSelects = Array.from(source.querySelectorAll("select"));
  const cloneSelects = Array.from(clone.querySelectorAll("select"));

  for (let i = 0; i < cloneSelects.length; i++) {
    const select = cloneSelects[i];
    const liveSelect = sourceSelects[i];
    const selectedText = liveSelect
      ? liveSelect.options[liveSelect.selectedIndex]?.text ?? ""
      : select.options[select.selectedIndex]?.text ?? "";

    const div = document.createElement("div");
    // Copy Tailwind classes so the replacement inherits dimensions,
    // padding, border, and typography from the original <select>.
    div.className = select.className;
    // Preserve inline styles too (scatters set backgroundImage to draw a
    // custom dropdown arrow — strip that since there's no select to
    // drop-down in the export).
    const inlineStyle = select.getAttribute("style") ?? "";
    div.setAttribute("style", inlineStyle);
    div.style.backgroundImage = "none";
    // Force flex layout for consistent vertical centering of the text.
    div.style.display = "flex";
    div.style.alignItems = "center";
    div.textContent = selectedText;

    select.parentNode?.insertBefore(div, select);
    select.parentNode?.removeChild(select);
  }
}
