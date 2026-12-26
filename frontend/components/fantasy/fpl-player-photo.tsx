"use client";

import Image from "next/image";
import sizing from "./pitch-type.module.css";
import { useState, type ReactNode } from "react";

/**
 * A player's headshot: ours first, FPL's behind it.
 *
 * THE CHAIN, AND WHY IT RUNS IN THIS ORDER:
 *
 *   1. Our own hosted headshot (`players.photo_url`, from TheSportsDB). It is
 *      the better art and it is the same face the player appears with
 *      everywhere else on this site — a squad whose photos change when you
 *      click through to a player page reads as two different databases.
 *   2. FPL's cut-out. Reached when a pick has no `players` row at all: the
 *      academy debutant our nightly ingest has not seen, and the transfer FPL
 *      listed this morning. **The two gaps are not the same gap**, which is the
 *      whole reason to keep both rather than pick one.
 *   3. The position code. No photo anywhere is normal, not an error; an empty
 *      grey box says nothing, and "GKP" at least says something.
 *
 * WHY THIS IS A CLIENT COMPONENT — the only one in the fantasy set.
 *
 * A URL that resolves is not a URL that returns an image, and neither source
 * publishes a manifest to check against. FPL's CDN in particular signals a
 * missing photo with **403, not 404**: `p590014.png` (Cardines) and
 * `p514514.png` (Koumas) both 403 today while `p226597.png` (Gabriel) is fine,
 * and five of one real fifteen-man squad came back 403. The only way to learn a
 * photo is absent is to ask for it, and a server component cannot react to that
 * without HEAD-probing fifteen URLs per squad on every cache miss. So the
 * fallback is an `onError` handler and this has to be a client leaf. Everything
 * else on the pitch stays server-rendered.
 *
 * THE TWO SOURCES ARE INTERCHANGEABLE, WHICH IS WHY SWAPPING IS SAFE. Both are
 * 500×500 RGBA cut-outs with the subject framed almost identically (alpha
 * bounding boxes 26–476 and 32–468 of 500), so a fallback swaps the pixels
 * without moving the crop. Neither needs its own object-position.
 *
 * A FAILING SOURCE IS REMEMBERED FOR THE LIFE OF THE COMPONENT, not retried.
 * `step` only ever moves forward, so a 403 costs one request per card per
 * mount rather than looping between two broken sources.
 */

/**
 * FPL's player cut-outs, keyed by the STABLE Opta code — never the
 * season-scoped element id, which is reassigned every August and would point
 * at a different person's face after a re-index.
 *
 * `250x250` in the path is FPL's own label for what is actually a 500×500
 * asset. Do not "fix" it to 500x500: that path 403s.
 */
function fplPhotoUrl(code: number): string {
  return `https://resources.premierleague.com/premierleague/photos/players/250x250/p${code}.png`;
}

export function FplPlayerPhoto({
  fplCode,
  ourPhotoUrl,
  positionShort,
  sizes = "120px",
  fallback,
}: {
  /** `fpl_code` — 0 for an unresolved pick, which has no FPL photo either. */
  fplCode: number;
  ourPhotoUrl: string | null;
  positionShort: string;
  /** The drawn width, for lists that show him smaller than a pitch card. */
  sizes?: string;
  /** Drawn instead of the bare position code when neither source has him. */
  fallback?: ReactNode;
}) {
  const sources = [ourPhotoUrl, fplCode > 0 ? fplPhotoUrl(fplCode) : null].filter(
    (s): s is string => s !== null,
  );

  const [step, setStep] = useState(0);
  const src = sources[step];

  if (src === undefined) {
    if (fallback !== undefined) return fallback;
    return (
      <span className={`pb-[0.45em] text-stat-xs text-text-primary/25 ${sizing.position}`}>
        {positionShort}
      </span>
    );
  }

  return (
    <Image
      // Keyed on the URL so React remounts on a swap. Without it the browser
      // can keep the failed element's error state and never load the fallback.
      key={src}
      src={src}
      alt=""
      fill
      // The pitch is at most 720px wide and a card is 17% of that, so these
      // never need more than ~240px even at 2x.
      sizes={sizes}
      className="object-cover object-top"
      onError={() => setStep((s) => s + 1)}
      // Decorative: the name sits directly beneath it, so a screen reader
      // announcing the player twice would be noise.
      aria-hidden="true"
    />
  );
}
