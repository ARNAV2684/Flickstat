"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clearFplManagerId, saveFplManagerId } from "@/lib/actions/fantasy";

/**
 * The one input in the connect flow: the user's FPL team ID.
 *
 * Same shape as the username editor on the account page — a transition around
 * a Server Action that returns a result object, with the error rendered inline
 * rather than thrown. On success it goes to /fantasy/team and refreshes so the
 * squad is read with the newly linked id rather than the one from the render
 * that produced this form. `getProfile` is memoized per render pass only, so
 * the refresh is enough — there is no persistent cache to bust.
 *
 * inputMode="numeric" (not type="number"): this is a digit string, not a
 * quantity — type="number" would bring spinners and scroll-to-change with it,
 * and it also rejects a pasted URL before our own parser gets a look at it.
 */
export function ManagerIdForm({ current }: { current: number | null }) {
  const router = useRouter();
  const [value, setValue] = useState(current ? String(current) : "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await saveFplManagerId(formData);
      if (res.ok) {
        // Straight to the squad, not back to /fantasy. The user came here to
        // link a team and the team is the payoff — and /fantasy would now
        // bounce them here anyway, so going via it would cost a second
        // navigation to reach the same place.
        router.push("/fantasy/team");
        router.refresh();
      } else {
        setError(res.error);
      }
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
        className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35"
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
        className="w-full rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3.5 py-3 text-[15px] text-text-primary placeholder:text-text-primary/30 focus:border-text-primary/20 focus:outline-none"
      />

      <p id="manager_id_help" className="text-[13px] leading-relaxed text-text-primary/40">
        Open your team on the FPL site and look at the address:{" "}
        <span className="font-mono text-text-primary/60">
          /entry/<span className="text-accent">1234567</span>/
        </span>{" "}
        — that number. Pasting the whole link works too.
      </p>

      {error && <p className="text-[13px] text-red-400">{error}</p>}

      <button
        type="submit"
        disabled={isPending || value.trim().length === 0}
        className="mt-1 w-full rounded-lg bg-text-primary px-4 py-3 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90 disabled:opacity-50"
      >
        {isPending ? "Saving…" : current ? "Update team" : "Connect team"}
      </button>

      {current && (
        <button
          type="button"
          onClick={unlink}
          disabled={isPending}
          className="text-[13px] text-text-primary/40 transition hover:text-red-400 disabled:opacity-50"
        >
          Disconnect this team
        </button>
      )}
    </form>
  );
}
