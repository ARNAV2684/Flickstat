"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { clearFplManagerId, saveFplManagerId } from "@/lib/actions/fantasy";

/**
 * The one input in the connect flow: the user's FPL team ID.
 *
 * Same shape as the username editor on the account page — a transition around
 * a Server Action that returns a result object, with the error rendered inline
 * rather than thrown. On success it navigates to `returnTo`, which is a
 * fresh server render and so reads the newly linked id without any cache being
 * busted — `getProfile` is memoized per render pass, not across requests.
 *
 * Navigating and NOT refreshing is load-bearing; see the note in `save`.
 *
 * inputMode="numeric" (not type="number"): this is a digit string, not a
 * quantity — type="number" would bring spinners and scroll-to-change with it,
 * and it also rejects a pasted URL before our own parser gets a look at it.
 */
export function ManagerIdForm({
  current,
  returnTo = "/fantasy/team",
}: {
  current: number | null;
  /** Where a successful save goes. A path the page chose, never one read
   *  straight from the URL. */
  returnTo?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(current ? String(current) : "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  /**
   * Set once the save has succeeded and we are on our way to the squad.
   *
   * `isPending` cannot say this on its own: a `router.push` started inside the
   * transition keeps it true until the destination commits, so the two states
   * — writing to the profile, and waiting on /fantasy/team — are one flag with
   * one label. That window is not short. /fantasy/team's shell arrives fast,
   * but the squad behind it is a chain of FPL calls, and a button still
   * reading "Saving…" a few seconds after the save finished is what a stuck
   * form looks like. Splitting the label is the difference between "this is
   * working" and "this has hung".
   */
  const [navigating, setNavigating] = useState(false);

  function save(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await saveFplManagerId(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }

      // Straight to the squad, not back to /fantasy. The user came here to
      // link a team and the team is the payoff — and /fantasy would now bounce
      // them here anyway, so going via it would cost a second navigation.
      //
      // NO `router.refresh()` AFTER THIS, AND THAT IS THE FIX FOR A REAL BUG.
      // `refresh()` re-fetches the CURRENT route, and at this instant the push
      // has not committed, so "current" is still /fantasy/connect — it
      // re-rendered the page being navigated away from and invalidated the
      // tree under the in-flight navigation. The push reached the server (a
      // 200 for /fantasy/team appears in the log) but never committed, so the
      // user sat on the form with the button stuck on "Saving…" forever,
      // because `isPending` only clears when the transition settles.
      //
      // It is not needed either: this is a different route, server-rendered
      // fresh on arrival, and `getProfile` is memoized per render pass rather
      // than cached across requests — there is nothing stale to bust. The
      // `refresh()` in `unlink` below is a different case and stays: that one
      // does not navigate, so re-rendering the current route is the point.
      setNavigating(true);
      router.push(returnTo);
    });
  }

  function unlink() {
    setError(null);
    startTransition(async () => {
      const res = await clearFplManagerId();
      if (res.ok) {
        setValue("");
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <form action={save} className="flex flex-col gap-3">
      <label
        htmlFor="manager_id"
        className="text-eyebrow text-text-primary/35"
      >
        FPL team ID
      </label>

      <input
        id="manager_id"
        name="manager_id"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        maxLength={60}
        placeholder="1234567"
        aria-describedby="manager_id_help"
        className="w-full rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3.5 py-3 text-body-large text-text-primary placeholder:text-text-primary/30 focus:border-text-primary/20 focus:outline-none"
      />

      <p id="manager_id_help" className="text-body-medium text-text-primary/40">
        Open your team on the FPL site and look at the address:{" "}
        <span className="text-stat-xs text-text-primary/60">
          /entry/<span className="text-orange-500">1234567</span>/
        </span>{" "}
        — that number. Pasting the whole link works too.
      </p>

      <p className="text-body-medium text-text-primary/40">
        We&rsquo;ll save your FPL manager name and your team&rsquo;s history to
        power your fantasy features. See our{" "}
        <Link
          href="/privacy"
          className="text-text-primary/80 underline underline-offset-2 transition-colors hover:text-orange-500"
        >
          Privacy Policy
        </Link>
        .
      </p>

      {error && <p className="text-body-medium text-red-400">{error}</p>}

      <button
        type="submit"
        disabled={isPending || value.trim().length === 0}
        className="mt-1 w-full rounded-lg bg-text-primary px-4 py-3 text-label-medium text-bg-primary transition hover:bg-text-primary/90 disabled:opacity-50"
      >
        {navigating
          ? "Opening your team…"
          : isPending
            ? "Saving…"
            : current
              ? "Update team"
              : "Connect team"}
      </button>

      {current && (
        <button
          type="button"
          onClick={unlink}
          disabled={isPending}
          className="text-body-medium text-text-primary/40 transition hover:text-red-400 disabled:opacity-50"
        >
          Disconnect this team
        </button>
      )}

      {/* Answers the two reasons someone stalls at this box: they don't know
          where the number is, or they're not sure they should give it out. */}
      <div className="mt-2 flex gap-2.5">
        <ShieldCheck
          aria-hidden
          className="mt-0.5 h-4 w-4 shrink-0 text-text-primary/40"
        />
        <p className="text-body-medium text-text-primary/45">
          Your team ID is public: it&rsquo;s the number in your own FPL
          address. We never ask for your FPL password.{" "}
          <Link
            href="/fantasy/fpl-team-id"
            className="text-label-medium text-text-primary/80 underline underline-offset-2 transition-colors hover:text-orange-500"
          >
            Where do I find my ID?
          </Link>
        </p>
      </div>
    </form>
  );
}
