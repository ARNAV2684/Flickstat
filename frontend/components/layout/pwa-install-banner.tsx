"use client";

import { useState, useEffect, useCallback } from "react";

/**
 * PWA Install Banner — shows a dismissible prompt that guides users
 * to install FlickStat as a home-screen app.
 *
 * Behaviour:
 * - Chrome/Edge (Android & desktop): offers a one-tap "Install" button via
 *   `beforeinstallprompt`. The event fires ONCE per page load and often
 *   BEFORE React hydrates, so an inline script in app/layout.tsx captures
 *   it early and stashes it on `window.__flickstatPWAPrompt` (relaying a
 *   `flickstat:pwa-prompt` event). This component seeds from that stash on
 *   mount — without it, fast-loading phones missed the event and everyone
 *   got the manual add-to-home-screen instructions instead of one tap.
 * - Safari (iOS): shows manual instructions (Share → Add to Home Screen).
 * - Already installed or dismissed: hidden.
 * - Remembers dismissal in localStorage for 30 days.
 */

const DISMISS_KEY = "flickstat-pwa-dismissed";
const DISMISS_DAYS = 30;

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Set by the early-capture inline script in app/layout.tsx. */
declare global {
  interface Window {
    __flickstatPWAPrompt?: BeforeInstallPromptEvent | null;
  }
}

function isDismissed(): boolean {
  if (typeof window === "undefined") return true;
  const ts = localStorage.getItem(DISMISS_KEY);
  if (!ts) return false;
  const diff = Date.now() - Number(ts);
  return diff < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

function dismiss() {
  localStorage.setItem(DISMISS_KEY, String(Date.now()));
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

type Platform = "ios" | "android" | "desktop";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

export function PwaInstallBanner() {
  const [visible, setVisible] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    // Don't show if already installed or recently dismissed
    if (isStandalone() || isDismissed()) return;

    setPlatform(detectPlatform());

    // Seed from the early-capture stash (layout.tsx inline script) — the
    // browser fired beforeinstallprompt before this component mounted.
    if (window.__flickstatPWAPrompt) {
      setDeferredPrompt(window.__flickstatPWAPrompt);
    }

    // Relay from the early-capture script when the event fires after mount.
    const relayHandler = () => {
      if (window.__flickstatPWAPrompt) {
        setDeferredPrompt(window.__flickstatPWAPrompt);
      }
    };
    window.addEventListener("flickstat:pwa-prompt", relayHandler);

    // Direct listener too — safety net in case the inline script is absent
    // (both fire for the same dispatch; setting the same state is harmless).
    const bipHandler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", bipHandler);

    // If the app gets installed through any path, retire the banner for good.
    const installedHandler = () => {
      dismiss();
      setVisible(false);
    };
    window.addEventListener("appinstalled", installedHandler);

    // Small delay so banner doesn't flash immediately on load
    const timer = setTimeout(() => setVisible(true), 3000);

    return () => {
      window.removeEventListener("flickstat:pwa-prompt", relayHandler);
      window.removeEventListener("beforeinstallprompt", bipHandler);
      window.removeEventListener("appinstalled", installedHandler);
      clearTimeout(timer);
    };
  }, []);

  // Announce ourselves on <html> while open. The mobile league pill
  // (components/layout/mobile-league-pill.tsx) floats in the same strip
  // above the bottom nav and hides itself on this attribute rather than
  // stacking under the banner. An attribute, not shared state, so the two
  // components stay independent.
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.dataset.pwaBanner = "open";
    return () => {
      delete root.dataset.pwaBanner;
    };
  }, [visible]);

  const handleDismiss = useCallback(() => {
    dismiss();
    setVisible(false);
  }, []);

  const handleInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      dismiss();
      setVisible(false);
    }
    // A BeforeInstallPromptEvent can only be prompt()ed once — clear both
    // the state and the early-capture stash so nothing reuses a spent event.
    window.__flickstatPWAPrompt = null;
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  if (!visible) return null;

  return (
    <div className="fixed bottom-[calc(var(--spacing-bottom-nav)+8px)] md:bottom-4 left-3 right-3 md:left-auto md:right-4 md:max-w-sm z-[60] animate-fade-in">
      <div className="relative rounded-2xl border border-white/[0.08] bg-[#141418]/95 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
        {/* Accent top edge */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-orange-300 dark:from-orange-500/40 via-orange-300 dark:via-orange-500/60 to-orange-300 dark:to-orange-500/40" />

        <div className="px-4 pt-4 pb-3.5">
          {/* Header row */}
          <div className="flex items-start justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-2.5">
              {/* App icon */}
              <div className="w-10 h-10 rounded-xl overflow-hidden border border-white/[0.08] shrink-0">
                <img
                  src="/icon.png"
                  alt="FlickStat"
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-[13px] font-bold text-white/90">
                  Get the FlickStat app
                </p>
                <p className="text-[10px] text-white/35 mt-0.5">
                  Add to your home screen for the best experience
                </p>
              </div>
            </div>

            {/* Close button */}
            <button
              onClick={handleDismiss}
              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/[0.06] transition-colors shrink-0 -mt-0.5 -mr-1"
              aria-label="Dismiss"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="text-white/30"
              >
                <line x1="3" y1="3" x2="11" y2="11" />
                <line x1="11" y1="3" x2="3" y2="11" />
              </svg>
            </button>
          </div>

          {/* Platform-specific content */}
          {platform === "ios" ? (
            <IosInstructions />
          ) : deferredPrompt ? (
            <InstallButton onInstall={handleInstall} />
          ) : platform === "android" ? (
            <AndroidFallback />
          ) : (
            <DesktopFallback />
          )}
        </div>
      </div>
    </div>
  );
}

/* ── One-tap install (Chrome/Edge with beforeinstallprompt) ── */
function InstallButton({ onInstall }: { onInstall: () => void }) {
  return (
    <button
      onClick={onInstall}
      className="w-full py-2.5 rounded-xl bg-orange-100 dark:bg-orange-500/15 border border-orange-100 dark:border-orange-500/20 text-orange-500 text-[12px] font-bold hover:bg-orange-200 dark:hover:bg-orange-500/25 transition-colors"
    >
      Install App
    </button>
  );
}

/* ── iOS Safari manual instructions ── */
function IosInstructions() {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] px-3.5 py-3">
      <p className="text-[11px] text-white/50 leading-relaxed">
        <span className="text-white/70 font-semibold">1.</span> Tap the{" "}
        <span className="inline-flex items-center align-middle mx-0.5">
          <ShareIcon />
        </span>{" "}
        <span className="text-white/70 font-semibold">Share</span> button in
        your browser toolbar
      </p>
      <p className="text-[11px] text-white/50 leading-relaxed mt-2">
        <span className="text-white/70 font-semibold">2.</span> Scroll down and
        tap{" "}
        <span className="text-white/70 font-semibold">
          &ldquo;Add to Home Screen&rdquo;
        </span>
      </p>
      <p className="text-[11px] text-white/50 leading-relaxed mt-2">
        <span className="text-white/70 font-semibold">3.</span> Tap{" "}
        <span className="text-white/70 font-semibold">&ldquo;Add&rdquo;</span>{" "}
        to confirm
      </p>
    </div>
  );
}

/* ── Android fallback (no beforeinstallprompt, e.g. Firefox) ── */
function AndroidFallback() {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] px-3.5 py-3">
      <p className="text-[11px] text-white/50 leading-relaxed">
        <span className="text-white/70 font-semibold">1.</span> Tap the{" "}
        <span className="text-white/70 font-semibold">
          <MoreIcon /> menu
        </span>{" "}
        in your browser
      </p>
      <p className="text-[11px] text-white/50 leading-relaxed mt-2">
        <span className="text-white/70 font-semibold">2.</span> Tap{" "}
        <span className="text-white/70 font-semibold">
          &ldquo;Add to Home Screen&rdquo;
        </span>{" "}
        or{" "}
        <span className="text-white/70 font-semibold">
          &ldquo;Install App&rdquo;
        </span>
      </p>
    </div>
  );
}

/* ── Desktop fallback (no beforeinstallprompt) ── */
function DesktopFallback() {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/[0.04] px-3.5 py-3">
      <p className="text-[11px] text-white/50 leading-relaxed">
        Open this site in{" "}
        <span className="text-white/70 font-semibold">Chrome</span> or{" "}
        <span className="text-white/70 font-semibold">Edge</span> and click the
        install icon{" "}
        <span className="inline-flex items-center align-middle mx-0.5">
          <InstallIcon />
        </span>{" "}
        in the address bar to add FlickStat as an app.
      </p>
    </div>
  );
}

/* ── Inline SVG icons ── */

function ShareIcon() {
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
      className="text-orange-400 dark:text-orange-500/70"
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="inline-block text-orange-400 dark:text-orange-500/70 align-middle"
    >
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

function InstallIcon() {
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
      className="text-orange-400 dark:text-orange-500/70"
    >
      <path d="M12 5v14" />
      <path d="M19 12l-7 7-7-7" />
      <line x1="5" y1="21" x2="19" y2="21" />
    </svg>
  );
}
