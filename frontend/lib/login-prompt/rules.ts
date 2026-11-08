/**
 * When to show the sign-in prompt to a visitor who isn't signed in.
 *
 * Pure functions over a small state object that lives in localStorage, so
 * every tab in the browser shares it. Nothing here touches the DOM or React;
 * components/auth/login-prompt.tsx owns the storage and the modal.
 *
 * THE RULES, evaluated once per page view at time `t`:
 *
 *   1. Never skipped: count page views. On the 6th, show the prompt.
 *   2. Skipped less than 4 hours ago: count the views in the last 3 minutes
 *      (t - 3min .. t) that came after the skip. At 10 or more, show it again.
 *      Skipping again moves the skip time to now, so the count starts over —
 *      which is what makes it come back every time someone races through.
 *   3. Skipped 4 hours ago or more: forget the skip and start again at rule 1.
 *
 * The 3-minute look-back is measured from each page view, not from fixed
 * blocks: at 10:02:15 it counts views between 9:59:15 and 10:02:15.
 *
 * This is a nudge for people, not scraping protection. It runs in the
 * browser, so a scraper never sees it and can clear the state at will.
 */

export const FIRST_PROMPT_AFTER = 5;
export const RAPID_VIEWS = 10;
export const RAPID_WINDOW_MS = 3 * 60 * 1000;
export const QUIET_PERIOD_MS = 4 * 60 * 60 * 1000;

export type PromptState = {
  /** Page views since the counter last reset (rule 1). */
  pageCount: number;
  /** Timestamps of page views inside the 3-minute look-back, oldest first. */
  recentViews: number[];
  /** When the prompt was last dismissed, or null if it hasn't been. */
  skippedAt: number | null;
  /** Last path counted, so a refresh of the same page isn't a new view. */
  lastPath: string | null;
};

export const initialState: PromptState = {
  pageCount: 0,
  recentViews: [],
  skippedAt: null,
  lastPath: null,
};

/**
 * Paths that never count as a page view and never show the prompt: the
 * sign-in flow itself, the account area, and internal tools.
 */
const EXCLUDED = [/^\/login(\/|$)/, /^\/welcome(\/|$)/, /^\/auth\//, /^\/account(\/|$)/, /^\/admin(\/|$)/, /^\/dev(\/|$)/];

export function isExcludedPath(path: string): boolean {
  return EXCLUDED.some((re) => re.test(path));
}

/** Record a page view at `now` and decide whether the prompt should open. */
export function recordPageView(
  state: PromptState,
  path: string,
  now: number,
): { state: PromptState; show: boolean } {
  if (isExcludedPath(path) || path === state.lastPath) {
    return { state, show: false };
  }

  let { pageCount, skippedAt } = state;

  // Rule 3: the quiet period is over, so start from scratch.
  if (skippedAt !== null && now - skippedAt >= QUIET_PERIOD_MS) {
    skippedAt = null;
    pageCount = 0;
  }

  const recentViews = [...state.recentViews, now].filter((t) => t > now - RAPID_WINDOW_MS);
  const next: PromptState = { pageCount: pageCount + 1, recentViews, skippedAt, lastPath: path };

  if (skippedAt === null) {
    // Rule 1.
    return { state: next, show: next.pageCount >= FIRST_PROMPT_AFTER };
  }

  // Rule 2: only views since the last skip count towards the rapid limit.
  const sinceSkip = recentViews.filter((t) => t > skippedAt).length;
  return { state: next, show: sinceSkip >= RAPID_VIEWS };
}

/** The visitor closed the prompt without signing in. */
export function recordSkip(state: PromptState, now: number): PromptState {
  return { ...state, skippedAt: now };
}

/** Parse whatever is in storage, falling back to a fresh state. */
export function parseState(raw: string | null): PromptState {
  if (!raw) return initialState;
  try {
    const v = JSON.parse(raw) as Partial<PromptState>;
    return {
      pageCount: typeof v.pageCount === "number" ? v.pageCount : 0,
      recentViews: Array.isArray(v.recentViews)
        ? v.recentViews.filter((t): t is number => typeof t === "number")
        : [],
      skippedAt: typeof v.skippedAt === "number" ? v.skippedAt : null,
      lastPath: typeof v.lastPath === "string" ? v.lastPath : null,
    };
  } catch {
    return initialState;
  }
}
