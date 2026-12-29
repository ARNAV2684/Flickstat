import { VizReady } from "./viz-ready";

/**
 * The flickstat wordmark: "flick" in the accent, "stat.com" in ink.
 *
 * Sized by hand, not with a typography preset: TYPOGRAPHY.md exempts the
 * wordmark. Same markup and sizes as the watermark Shareable stamps on an
 * exported card (components/ui/shareable.tsx), so an API image and a card
 * saved from the site carry the identical mark.
 */
export function Wordmark() {
  return (
    <span className="inline-flex items-center select-none" aria-label="flickstat.com">
      <span className="text-orange-500 font-black tracking-tight text-[13px] leading-none">flick</span>
      <span className="text-text-primary font-black tracking-tight text-[13px] leading-none -ml-[2px]">stat</span>
      <span className="text-text-primary font-black tracking-tight text-[13px] leading-none">.com</span>
    </span>
  );
}

interface EmbedFrameProps {
  /** `live`: the interactive card for an iframe. `static`: the export
   *  layout the PNG renderer screenshots. */
  mode: "live" | "static";
  /** "Elliot Anderson · Nottingham Forest · Midfielder". */
  context: string[];
  /** The card's page on flickstat.com, UTM-tagged. */
  pageUrl: string;
  /** Portrait images: the frame's minimum height in CSS px, so a short card
   *  still fills the 1080 x 1350 canvas. */
  minHeight?: number;
  children: React.ReactNode;
}

export function EmbedFrame({ mode, context, pageUrl, minHeight, children }: EmbedFrameProps) {
  if (mode === "static") {
    // The export layout, as Shareable builds it: the context line above the
    // card, the wordmark bottom-left. data-shareable-capture lets a card hide
    // its on-screen-only hints, exactly as it does in a saved image.
    return (
      <div data-embed-root="" className="bg-bg-primary p-6" style={minHeight ? { minHeight } : undefined}>
        <div data-embed-capture="" data-shareable-capture="" className="relative">
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-eyebrow text-text-muted">
            {context.map((c, i) => (
              <span key={i} className="contents">
                {i > 0 && <span>·</span>}
                <span>{c}</span>
              </span>
            ))}
          </div>
          {children}
          <div className="pointer-events-none absolute bottom-5 left-5 z-10 flex items-center">
            <Wordmark />
          </div>
        </div>
        <VizReady />
      </div>
    );
  }

  return (
    <div data-embed-root="" className="min-h-screen bg-bg-primary p-3 sm:p-4">
      {children}
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <a href={pageUrl} target="_blank" rel="noopener" className="flex items-center" aria-label="Open flickstat.com">
          <Wordmark />
        </a>
        <a
          href={pageUrl}
          target="_blank"
          rel="noopener"
          className="text-label-small text-text-muted transition-colors hover:text-text-primary"
        >
          View on Flickstat &rarr;
        </a>
      </div>
      <VizReady />
    </div>
  );
}
