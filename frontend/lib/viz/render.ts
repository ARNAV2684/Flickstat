import "server-only";

import { createHash } from "node:crypto";
import { renderBypassToken } from "./sign";
import { existsSync } from "node:fs";
import puppeteer, { type Browser } from "puppeteer-core";
import { createAdminClient } from "@/lib/supabase/admin";
import { RENDER_SIZES, RENDER_VERSION, type RenderSize } from "./common";

/* ═══════════════════════════════════════════════════════════
   PNG renderer: a headless Chromium screenshots the card's static embed,
   so the image is the site's own card, pixel for pixel, with the
   flickstat.com mark Shareable stamps on a saved card.

   On Vercel it runs @sparticuz/chromium; locally, the installed Chrome
   (or CHROME_PATH). Renders are cached in the `viz-renders` Storage bucket,
   keyed on the request and the data version, so a repeat request is a file
   read and the nightly pipeline run refreshes images with the data.
   ═══════════════════════════════════════════════════════════ */

const BUCKET = "viz-renders";

const LOCAL_CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter((p): p is string => !!p);

let browserPromise: Promise<Browser> | null = null;

/** One browser per server instance, reused across requests (Fluid Compute
 *  keeps instances warm), relaunched if it died. */
async function getBrowser(): Promise<Browser> {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b?.connected) return b;
    browserPromise = null;
  }
  browserPromise = (async () => {
    if (process.env.VERCEL) {
      const chromium = (await import("@sparticuz/chromium")).default;
      return puppeteer.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(),
        headless: true,
      });
    }
    const executablePath = LOCAL_CHROME.find((p) => existsSync(p));
    if (!executablePath) throw new Error("No Chrome found for the renderer. Set CHROME_PATH.");
    return puppeteer.launch({ executablePath, headless: true });
  })();
  return browserPromise;
}

/* At most MAX_RENDERS pages open per server instance. A render is the one
 * expensive thing the API does (a browser tab, ~2 s); a burst of uncached
 * requests, from one key or many, queues here instead of opening a tab per
 * request. The cache absorbs repeats, and each account's daily limit caps
 * the total. */
const MAX_RENDERS = 3;
let active = 0;
const waiting: (() => void)[] = [];

async function slot(): Promise<() => void> {
  if (active >= MAX_RENDERS) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  return () => {
    active--;
    waiting.shift()?.();
  };
}

export async function renderEmbedPng(embedUrl: string, size: RenderSize): Promise<Buffer> {
  const { width, dpr } = RENDER_SIZES[size];
  const release = await slot();
  const browser = await getBrowser().catch((e) => {
    release();
    throw e;
  });
  const page = await browser.newPage();
  try {
    // A headless browser announces itself as HeadlessChrome, which
    // vercel.json denies (it blocks script user agents). The renderer is
    // fetching our own public page, so it presents as the Chrome it is.
    const ua = (await browser.userAgent()).replace("HeadlessChrome", "Chrome");
    await page.setUserAgent(ua);
    await page.setExtraHTTPHeaders({ "accept-language": "en-GB,en;q=0.9" });
    // The firewall challenges headless browsers on www, the renderer
    // included. It lets a request past on /embed when it carries the bypass
    // secret, so the renderer adds it, but ONLY to requests for our own
    // origin: the page also loads crests from other hosts, and a header set
    // with setExtraHTTPHeaders would go to them too.
    const bypass = renderBypassToken();
    if (bypass) {
      const ours = new URL(embedUrl).origin;
      await page.setRequestInterception(true);
      page.on("request", (req) => {
        if (req.isInterceptResolutionHandled()) return;
        const headers = new URL(req.url()).origin === ours
          ? { ...req.headers(), "x-flickstat-render": bypass }
          : req.headers();
        void req.continue({ headers });
      });
    }
    // Reduced motion: an image is one still frame, and the cards honour this
    // by painting their settled state (Momentum paints the finished match
    // instead of playing from kick-off). The animation wait below stays as a
    // net for anything that still moves.
    await page.emulateMediaFeatures([
      { name: "prefers-color-scheme", value: "dark" },
      { name: "prefers-reduced-motion", value: "reduce" },
    ]);
    // Tall viewport: every image is on screen, so none waits on lazy loading.
    await page.setViewport({ width, height: 2400, deviceScaleFactor: dpr });

    await page.goto(embedUrl, { waitUntil: "load", timeout: 30_000 });
    // Lazy images below the window never start loading, and the wait below
    // would hold on them: a card taller than the window (the price board, a
    // long squad) timed out. An image is one frame, so load every image now.
    await page.evaluate(() => {
      for (const img of document.querySelectorAll("img[loading=lazy]")) (img as HTMLImageElement).loading = "eager";
    });
    // The card must be ready: no card, no image.
    await page.waitForFunction(() => document.documentElement.dataset.vizReady === "1", { timeout: 20_000 });
    // Its images get a fair wait, but a slow photo must not cost the whole
    // image: a board of thirty player photos can outlast it, and a missing
    // headshot beats no picture, so a timeout here is not an error. Hidden
    // images (the other layout's half of a card) never load and do not count.
    await page
      .waitForFunction(
        () => [...document.images].every((i) => i.complete || i.getClientRects().length === 0),
        { timeout: 20_000 },
      )
      .catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    // Cards animate in (bars grow, arrows draw). Wait for every finite CSS
    // animation and transition to end, so the image is the settled card,
    // not a frame from the middle; looping ones are left running.
    await page.evaluate(async () => {
      // Some cards start only once they scroll into view; let that land.
      await new Promise((r) => setTimeout(r, 300));
      const finite = document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity);
      await Promise.race([
        Promise.allSettled(finite.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 5000)),
      ]);
    });

    const root = await page.$("[data-embed-root]");
    if (!root) throw new Error("The embed rendered no card.");
    const png = await root.screenshot({ type: "png" });
    return Buffer.from(png);
  } finally {
    await page.close().catch(() => {});
    release();
  }
}

/** The cache key: card, entity, filters (in the card's own order), size,
 *  data version and design version. Any change to one is a new image. */
export function renderKey(parts: {
  viz: string;
  slug: string;
  params: Record<string, string>;
  size: RenderSize;
  dataVersion: string;
}): string {
  const raw = JSON.stringify([RENDER_VERSION, parts.viz, parts.slug, parts.params, parts.size, parts.dataVersion]);
  const h = createHash("sha256").update(raw).digest("hex").slice(0, 32);
  return `${parts.viz}/${parts.slug}/${h}.png`;
}

export async function readCachedRender(key: string): Promise<Buffer | null> {
  const { data, error } = await createAdminClient().storage.from(BUCKET).download(key);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}

export async function writeCachedRender(key: string, png: Buffer): Promise<void> {
  // A failed cache write costs the next request a render, nothing more.
  await createAdminClient()
    .storage.from(BUCKET)
    .upload(key, png, { contentType: "image/png", upsert: true })
    .catch(() => {});
}
