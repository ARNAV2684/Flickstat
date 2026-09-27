/**
 * One share chain, used by every caller that sends a LINK.
 *
 * WHY THIS IS A HELPER AND NOT INLINE. Three call sites want the same
 * behaviour (the card menu in `Shareable`, the player `ShareButton`, and
 * anything added later), and the interesting part is not the happy path, it
 * is the order of the fallbacks. Getting that order wrong fails silently on
 * exactly the devices most of our traffic comes from.
 *
 * THE CHAIN, IN ORDER:
 *
 *   1. `navigator.share` — iOS Safari, Android Chrome, Windows Chrome/Edge,
 *      macOS Safari. This is the one that opens WhatsApp directly.
 *   2. `navigator.clipboard.writeText` — desktop Firefox, and anything where
 *      the share API is missing. Needs a secure context (https, or localhost
 *      in dev), so it can reject even where it exists.
 *   3. `window.prompt` — last resort, with the URL preselected so the user can
 *      copy it by hand.
 *
 * IN-APP BROWSERS ARE WHY STEP 3 EXISTS. A link opened from Instagram or
 * Facebook runs in a webview where the share API is frequently absent AND
 * clipboard writes can be denied without throwing anything useful. Those are
 * the users who arrived from a share and are most likely to share again, so
 * the chain has to end somewhere they can still see the URL. Failing silently
 * is the one outcome that is not acceptable.
 *
 * `navigator.share` IS CALLED BEFORE ANY `await`. iOS drops the user-gesture
 * privilege across an await boundary and then rejects the call, so the caller
 * must invoke this directly from the tap handler and this function must not
 * do any async work ahead of the share attempt.
 */

export type ShareOutcome =
  /** Native sheet opened and the user picked something. */
  | "shared"
  /** URL is on the clipboard; the caller should confirm that on screen. */
  | "copied"
  /** We fell all the way through to the prompt. */
  | "prompted"
  /** User dismissed the native sheet. Not an error, show nothing. */
  | "dismissed"
  /** Nothing worked. The caller should surface the URL some other way. */
  | "failed";

export interface ShareLinkInput {
  /** Absolute URL. Relative paths do not survive the native share sheet. */
  url: string;
  /** Sheet title. Keep it short, some targets truncate hard. */
  title: string;
  /** Optional blurb. WhatsApp shows this above the link. */
  text?: string;
}

export async function shareLink({
  url,
  title,
  text,
}: ShareLinkInput): Promise<ShareOutcome> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (err) {
      // AbortError means the user closed the sheet on purpose. Treat that as
      // done rather than falling through to the clipboard, which would copy a
      // link they just decided not to send.
      if ((err as DOMException)?.name === "AbortError") return "dismissed";
      // Anything else (webview with a broken implementation, permission
      // policy) falls through to the clipboard below.
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return "copied";
    } catch {
      // Insecure context or a webview that denies clipboard access.
    }
  }

  try {
    window.prompt("Copy this link:", url);
    return "prompted";
  } catch {
    return "failed";
  }
}

/**
 * Absolute URL for a card on the current page.
 *
 * `?v=` RATHER THAN `#hash`, DELIBERATELY. With a hash the browser runs its
 * own scroll attempt at load, before the card has streamed in, finds nothing,
 * and never tries again; Safari will also fight a manual scroll issued after
 * its own. A query parameter leaves the scrolling entirely to
 * `SharedCardArrival`, which can wait for the element to exist.
 */
export function cardUrl(cardId?: string): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  // Drop anything transient so a shared link is the card, not the reader's
  // current filter state.
  url.hash = "";
  if (cardId) {
    url.searchParams.set("v", cardId);
  } else {
    url.searchParams.delete("v");
  }
  return url.toString();
}
