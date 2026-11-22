/**
 * Match-viz colour resolution
 * ===========================
 *
 * Several EPL teams share a primary colour family:
 *   - Red:    Arsenal, Bournemouth, Brentford, Liverpool, Man Utd, Forest, Sunderland
 *   - Blue:   Brighton, Chelsea, C. Palace, Everton (Man City's sky-blue is
 *             distinct enough to not clash)
 *   - Claret: Aston Villa, Burnley, West Ham
 *   - White:  Fulham, Leeds, Newcastle, Tottenham
 *
 * When two colour-siblings play each other, visualisations that render
 * both teams on the same canvas (combined shot map, xG bar) become
 * indistinguishable. This helper picks display colours that guarantee
 * a readable contrast between the two teams AND readable contrast
 * against the dark card background.
 *
 * Two-stage resolution:
 *
 *   1) CLASH — home and away must differ enough to tell apart.
 *      Euclidean distance in RGB space < CLASH_THRESHOLD is a clash.
 *      On clash, swap away to its secondary. If secondary also clashes
 *      (rare), fall back to gold.
 *
 *   2) VISIBILITY — whichever colours we picked must be bright enough
 *      to stand out on the dark card background. Teams with very dark
 *      secondaries (Spurs #132257, Newcastle #241F20, Fulham #000000,
 *      Bournemouth #000000, Wolves #231F20) would otherwise vanish.
 *      We lift lightness (in HSL) until relative luminance clears
 *      MIN_LUMINANCE, preserving hue and saturation. A lifted Spurs
 *      navy still reads as navy, just brighter — team identity stays
 *      intact unlike a gold fallback.
 *
 * Applied to: components/match/shot-map.tsx, components/match/xg-bar.tsx
 */

const CLASH_THRESHOLD = 100;
const CLASH_FALLBACK = "#FFD700"; // bright gold — last-resort, only fires if both primary AND secondary clash
const MIN_LUMINANCE = 0.12; // below this a colour disappears on the dark card bg
// This runs server-side with no way to know which theme the visitor will
// see, so the same computed colour has to hold up on BOTH a near-black and
// a near-white card. Above this, a colour (e.g. Ghana/Germany/Switzerland's
// near-white primary) disappears on the light card the same way a too-dark
// colour disappears on the dark one. 0.3 is the WCAG "large text" 3:1 floor
// against a ~white (luminance ≈1.0) card: (1.05)/(0.3+0.05) ≈ 3:1. (0.55
// was a mistake — that only clears ~1.75:1 against white.)
const MAX_LUMINANCE = 0.3;

/** Parse a CSS hex string (`#RRGGBB` or `#RGB`) into an [r, g, b] tuple. */
function parseHex(hex: string): [number, number, number] {
  const h = hex.replace(/^#/, "");
  if (h.length === 3) {
    // #RGB shorthand → expand each digit
    const r = parseInt(h[0] + h[0], 16);
    const g = parseInt(h[1] + h[1], 16);
    const b = parseInt(h[2] + h[2], 16);
    return [r, g, b];
  }
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return [r, g, b];
}

/** Format [r,g,b] as `#rrggbb`. */
function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const h = (n: number) => clamp(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Euclidean distance between two hex colours in RGB space. */
function rgbDistance(a: string, b: string): number {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

/** WCAG relative luminance in [0,1]. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** RGB → HSL. Each returned channel is normalised to [0,1]. */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

/** HSL → RGB. Inputs in [0,1], outputs in [0,255]. */
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1 / 3) * 255];
}

/**
 * Push a colour's luminance into a band that's legible on BOTH the dark and
 * light card background — too-dark colours get lifted (as before), and
 * too-light colours (a team/nation whose primary is white or near-white,
 * e.g. Ghana, Germany, Switzerland) now get pulled back down. Hue and
 * saturation are preserved either way — Spurs navy stays "navy, but
 * lighter", Ghana white becomes "white, but dimmed enough to read".
 *
 * For pure black / white (S ≈ 0) the result is grey — unavoidable since
 * there's no hue to preserve.
 */
export function lightenIfVisible(hex: string, minLuminance: number = MIN_LUMINANCE): string {
  const lum = relativeLuminance(hex);
  if (lum >= minLuminance && lum <= MAX_LUMINANCE) return hex;

  const [r, g, b] = parseHex(hex);
  const [h, s, startL] = rgbToHsl(r, g, b);
  let l = startL;

  if (lum < minLuminance) {
    // Too dark — iteratively raise lightness until luminance clears the
    // floor. Cap L at 0.75 so we don't wash colours out to near-white.
    for (let step = 0; step < 30; step++) {
      l += 0.03;
      if (l > 0.75) l = 0.75;
      const [nr, ng, nb] = hslToRgb(h, s, l);
      const hex2 = toHex(nr, ng, nb);
      if (relativeLuminance(hex2) >= minLuminance || l >= 0.75) return hex2;
    }
    return hex; // should be unreachable
  }

  // Too light — iteratively lower lightness until luminance clears the
  // ceiling. Floor L at 0.3 so it stays a colour, not mud.
  for (let step = 0; step < 30; step++) {
    l -= 0.03;
    if (l < 0.3) l = 0.3;
    const [nr, ng, nb] = hslToRgb(h, s, l);
    const hex2 = toHex(nr, ng, nb);
    if (relativeLuminance(hex2) <= MAX_LUMINANCE || l <= 0.3) return hex2;
  }
  return hex; // should be unreachable
}

export interface TeamColours {
  primary: string | null;
  secondary: string | null;
}

export interface MatchDisplayColours {
  homeColor: string;
  awayColor: string;
  /** True iff we swapped the away team off its primary due to a clash. */
  awayIsAdjusted: boolean;
}

/**
 * Resolve the pair of colours to render for a combined match viz.
 *
 * Flow:
 *   1. Home keeps its primary; away uses its primary if there's no clash.
 *   2. On clash, swap away to its secondary. If that also clashes, gold.
 *   3. Finally, lift any chosen colour that's too dark for the dark background.
 *      This preserves team identity while guaranteeing visibility.
 *
 * @param home   The home team's stored colours (primary + secondary)
 * @param away   The away team's stored colours (primary + secondary)
 * @param fallbackHome  Colour to use if home.primary is missing (default dark grey)
 */
export function getMatchColours(
  home: TeamColours,
  away: TeamColours,
  fallbackHome: string = "#2e2b2c",
): MatchDisplayColours {
  const homePrimary = home.primary ?? fallbackHome;
  const awayPrimary = away.primary ?? fallbackHome;

  let homeColor = homePrimary;
  let awayColor = awayPrimary;
  let awayIsAdjusted = false;

  // Stage 1: clash detection between home and away
  if (rgbDistance(homePrimary, awayPrimary) <= CLASH_THRESHOLD) {
    if (away.secondary && rgbDistance(homePrimary, away.secondary) > CLASH_THRESHOLD) {
      awayColor = away.secondary;
      awayIsAdjusted = true;
    } else {
      // Both primary AND secondary clash (or secondary missing) — gold fallback
      awayColor = CLASH_FALLBACK;
      awayIsAdjusted = true;
    }
  }

  // Stage 2: visibility lift — ensure both colours are bright enough on the dark bg
  homeColor = lightenIfVisible(homeColor);
  awayColor = lightenIfVisible(awayColor);

  return { homeColor, awayColor, awayIsAdjusted };
}
