"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { X } from "lucide-react";
import { acceptPolicies } from "@/lib/actions/policies";

const linkClass =
  "text-text-primary underline underline-offset-2 transition-colors hover:text-orange-500";

/**
 * A small card in the corner asking a signed-in user to accept the current
 * policies. It doesn't block the page. Closing it only puts it off: it is back
 * on the next full page load, until they accept.
 *
 * The links open in a new tab so reading a policy doesn't lose the page.
 */
export function PolicyNotice() {
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Not in the middle of onboarding; it shows once they're through.
  const visible = open && !/^\/welcome(\/|$)/.test(pathname);

  // The install banner and the mobile league pill share this corner. Both hide
  // on this attribute (app/globals.css) instead of stacking under the card.
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.dataset.policyNotice = "open";
    return () => {
      delete root.dataset.policyNotice;
    };
  }, [visible]);

  if (!visible) return null;

  function accept() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await acceptPolicies();
        if (res.ok) setOpen(false);
        else setError(res.error);
      } catch {
        setError("That didn't save. Please try again.");
      }
    });
  }

  return (
    <section
      aria-labelledby="policy-notice-title"
      className="fixed bottom-[calc(var(--spacing-bottom-nav)+8px)] left-3 right-3 z-[54] animate-fade-in rounded-2xl border border-text-primary/[0.08] bg-bg-card p-4 shadow-2xl md:bottom-4 md:left-auto md:right-4 md:w-[360px]"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="policy-notice-title" className="text-label-medium text-text-primary">
          We&rsquo;ve updated our policies
        </h2>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close for now"
          className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-text-primary/45 transition hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-orange-500"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 flex items-start gap-2.5">
        <input
          id="policy-notice-accept"
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-orange-500"
        />
        <label
          htmlFor="policy-notice-accept"
          className="text-body-medium text-text-primary/65"
        >
          I agree to the{" "}
          <Link href="/terms" target="_blank" className={linkClass}>
            Terms of Service
          </Link>{" "}
          and have read the{" "}
          <Link href="/privacy" target="_blank" className={linkClass}>
            Privacy Policy
          </Link>
          .
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-body-small text-red-400">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={accept}
        disabled={!checked || isPending}
        className="mt-3 w-full rounded-lg bg-text-primary px-4 py-2 text-label-medium text-bg-primary transition hover:bg-text-primary/90 disabled:opacity-40"
      >
        {isPending ? "Saving…" : "Continue"}
      </button>
    </section>
  );
}
