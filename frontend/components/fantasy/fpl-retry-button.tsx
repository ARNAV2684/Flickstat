"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * "Try again" for the `unavailable` state.
 *
 * `router.refresh()` RATHER THAN `location.reload()`. A full reload throws away
 * the whole React tree and re-runs the auth round trip for what is, nine times
 * out of ten, one FPL request that timed out. `refresh()` re-runs the server
 * render in place and keeps client state.
 *
 * It is worth having at all because `unavailable` is genuinely transient: it is
 * what `safeFallback` returns when the FPL API times out or 5xxs, and the retry
 * usually succeeds. The alternative — telling the user to reload — is asking
 * them to do by hand what a button does better.
 *
 * DISABLED WHILE PENDING, with the label changing too. A retry that looks
 * identical before and after the click invites a second click, which queues a
 * second render of a page that is already re-rendering.
 */
export function FplRetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-text-primary px-5 py-2.5 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-wait disabled:opacity-60"
    >
      <RotateCw aria-hidden="true" className={`size-4 ${pending ? "animate-spin" : ""}`} />
      {pending ? "Retrying…" : "Try again"}
    </button>
  );
}
