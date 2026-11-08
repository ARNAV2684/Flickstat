"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import {
  signInWithMagicLink,
  signInWithOAuth,
  type AuthFormState,
} from "@/app/(auth)/actions";
import {
  parseState,
  recordPageView,
  recordSkip,
  type PromptState,
} from "@/lib/login-prompt/rules";
import { LoginPromptArt } from "./login-prompt-art";

/**
 * The sign-in prompt for visitors who aren't signed in. Mounted from the root
 * layout by LoginPromptGate, which never renders it for a signed-in user.
 *
 * Every pathname change is a page view; lib/login-prompt/rules.ts decides
 * whether it opens the prompt. State lives in localStorage so all tabs share
 * it: a skip in one tab quiets every tab, and one that is open elsewhere
 * closes itself through the `storage` event.
 *
 * Closing it any way — the X, Escape, or the backdrop — counts as a skip.
 */

const STORAGE_KEY = "fs:login-prompt";

function readState(): PromptState {
  try {
    return parseState(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseState(null);
  }
}

function writeState(state: PromptState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or blocked storage: the prompt just won't remember.
  }
}

export function LoginPrompt() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const openedAt = useRef(0);

  useEffect(() => {
    const now = Date.now();
    const { state, show } = recordPageView(readState(), pathname, now);
    writeState(state);
    if (show) {
      openedAt.current = now;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the verdict comes from localStorage, outside React
      setOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== STORAGE_KEY) return;
      const { skippedAt } = parseState(e.newValue);
      if (skippedAt !== null && skippedAt >= openedAt.current) setOpen(false);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function onOpenChange(next: boolean) {
    if (next) return;
    writeState(recordSkip(readState(), Date.now()));
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-greys-950/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          className={
            // Phones: a sheet from the bottom, art as a banner on top.
            // md+: a centred two-panel card, art bleeding to the left edge
            // (overflow-y-auto clips it to the card's rounded corners).
            "fixed inset-x-0 bottom-0 z-[61] flex max-h-[94dvh] flex-col overflow-y-auto rounded-t-[28px] bg-bg-card p-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-2xl outline-none " +
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-10 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-200 " +
            "md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:grid md:w-[min(880px,calc(100vw-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:grid-cols-2 md:rounded-[28px] md:p-0 md:data-[state=open]:slide-in-from-bottom-4 md:data-[state=open]:zoom-in-95"
          }
        >
          <ArtPanel />
          <FormPanel next={pathname} />

          <Dialog.Close
            aria-label="Close"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-greys-950/50 text-greys-50 backdrop-blur transition hover:bg-greys-950/70 focus-visible:outline-2 focus-visible:outline-accent md:right-5 md:top-5 md:bg-text-primary/[0.05] md:text-text-primary/60 md:backdrop-blur-none md:hover:bg-text-primary/[0.1] md:hover:text-text-primary"
          >
            <X className="h-[18px] w-[18px]" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ArtPanel() {
  return (
    <div className="relative h-40 shrink-0 overflow-hidden rounded-[22px] bg-greys-950 md:h-auto md:min-h-[540px] md:rounded-none">
      <LoginPromptArt className="absolute inset-0 h-full w-full" />
      <div className="relative flex h-full flex-col justify-between p-5 md:p-8">
        <p className="max-w-[16ch] text-[24px] font-semibold leading-[1.1] tracking-tight text-greys-50 md:text-[38px]">
          Stats that hit different.
        </p>
        <p className="hidden text-[13px] text-greys-50/60 md:block">
          Live scores · Player ratings · Match predictions
        </p>
      </div>
    </div>
  );
}

const initialState: AuthFormState = {};

function FormPanel({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signInWithMagicLink, initialState);

  return (
    <div className="relative isolate flex flex-col justify-center px-4 pb-4 pt-6 md:px-10 md:py-10">
      {/* The art's floodlight spilling across the form, so the two halves read
          as one lit space. Desktop only, where the panels sit side by side. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 hidden bg-radial-[ellipse_90%_70%_at_0%_75%] from-orange-500/5 to-transparent to-70% md:block dark:from-orange-500/10"
      />

      <Image src="/logo.png" alt="" width={40} height={40} className="hidden dark:block" />
      <Image src="/logo-light.png" alt="" width={40} height={40} className="block dark:hidden" />

      <Dialog.Title className="mt-4 text-[26px] font-semibold tracking-tight text-text-primary md:mt-5 md:text-[32px]">
        Join FlickStat
      </Dialog.Title>
      <Dialog.Description className="mt-1.5 text-[14px] leading-snug text-text-primary/55">
        Sign in or create a free account to follow your teams and make match predictions.
      </Dialog.Description>

      <hr className="my-5 border-text-primary/[0.08] md:my-6" />

      <form action={signInWithOAuth.bind(null, "google")}>
        <input type="hidden" name="next" value={next} />
        <button
          type="submit"
          // Raised: a step lighter than the card, lit along the top edge.
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-greys-200 bg-bg-card px-4 py-3 text-[14px] font-medium text-text-primary shadow-[0_1px_2px] shadow-greys-200 transition hover:bg-greys-50 dark:border-greys-700 dark:bg-greys-700 dark:shadow-greys-950 dark:inset-shadow-[0_1px_0] dark:inset-shadow-greys-600 dark:hover:border-greys-600 dark:hover:bg-greys-600 dark:hover:inset-shadow-greys-500"
        >
          <GoogleMark />
          Continue with Google
        </button>
      </form>

      <div className="my-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-text-primary/[0.08]" />
        <span className="text-[12px] uppercase tracking-wide text-text-primary/40">or</span>
        <span className="h-px flex-1 bg-text-primary/[0.08]" />
      </div>

      {state.success ? (
        <p className="rounded-xl border border-orange-500/30 bg-orange-500/[0.06] px-4 py-3 text-[14px] text-text-primary/80">
          Check your inbox — we sent you a sign-in link.
        </p>
      ) : (
        <form action={action} className="flex flex-col">
          <input type="hidden" name="next" value={next} />
          <label htmlFor="login-prompt-email" className="mb-1.5 text-[13px] text-text-primary/55">
            Your email
          </label>
          <input
            id="login-prompt-email"
            type="email"
            name="email"
            required
            autoComplete="email"
            placeholder="you@email.com"
            // Sunk: a step darker than the card, shaded along the top edge.
            className="w-full rounded-xl border border-greys-200 bg-greys-100 px-4 py-3 text-[15px] text-text-primary inset-shadow-[0_1px_2px] inset-shadow-greys-300 placeholder:text-greys-400 transition focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15 dark:border-greys-950 dark:bg-greys-900 dark:inset-shadow-greys-950 dark:placeholder:text-greys-500"
          />
          <button
            type="submit"
            disabled={pending}
            // Raised and lit: top highlight, a darker bottom edge, and it
            // presses down a pixel.
            className="mt-4 w-full rounded-xl border-b border-orange-800 bg-linear-to-b from-orange-500 to-orange-600 px-4 py-3 text-[15px] font-semibold text-greys-50 inset-shadow-[0_1px_0] inset-shadow-orange-400 shadow-[0_8px_24px_-8px] shadow-orange-500/70 transition hover:from-orange-600 hover:to-orange-700 active:translate-y-px disabled:opacity-60 disabled:active:translate-y-0"
          >
            {pending ? "Sending…" : "Continue with email"}
          </button>
          <p className="mt-3 text-center text-[12px] text-text-primary/45">
            No password needed — we&apos;ll email you a sign-in link.
          </p>
        </form>
      )}

      {state.error && <p className="mt-3 text-[13px] text-red-400">{state.error}</p>}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.27a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  );
}
