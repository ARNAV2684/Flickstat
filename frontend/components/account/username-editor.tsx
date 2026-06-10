"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setUsername } from "@/lib/actions/profile";

/**
 * Inline username claim/change on the profile page. Reuses the shared
 * setUsername action (unique handle, surfaces "taken" on a 23505 conflict).
 * On success it refreshes the route so the new handle shows here and in the
 * header nav.
 */
export function UsernameEditor({ current }: { current: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(current ?? "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await setUsername(formData);
      if (res.ok) {
        setEditing(false);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[1.5px] text-white/35">
            Username
          </p>
          <p className="mt-1 truncate text-[15px] text-white/90">
            {current ? (
              `@${current}`
            ) : (
              <span className="text-white/45">Not set</span>
            )}
          </p>
        </div>
        <button
          onClick={() => {
            setValue(current ?? "");
            setError(null);
            setEditing(true);
          }}
          className="shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-[13px] font-medium text-white/85 transition hover:bg-white/[0.06]"
        >
          {current ? "Change" : "Set username"}
        </button>
      </div>
    );
  }

  return (
    <form action={save} className="flex flex-col gap-2.5">
      <p className="font-mono text-[11px] uppercase tracking-[1.5px] text-white/35">
        Username
      </p>
      <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 focus-within:border-white/20">
        <span className="text-[14px] text-white/35">@</span>
        <input
          name="username"
          value={value}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
          autoFocus
          autoComplete="off"
          maxLength={20}
          placeholder="your_handle"
          className="w-full bg-transparent px-1 py-2.5 text-[14px] text-white placeholder:text-white/35 focus:outline-none"
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-white px-4 py-2 text-[13px] font-semibold text-black transition hover:bg-white/90 disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(false);
            setError(null);
          }}
          className="rounded-lg border border-white/[0.08] px-4 py-2 text-[13px] text-white/70 transition hover:bg-white/[0.04]"
        >
          Cancel
        </button>
      </div>
      <p className="text-[12px] text-white/40">
        3–20 characters — lowercase letters, numbers, or underscore.
      </p>
      {error && <p className="text-[13px] text-red-400">{error}</p>}
    </form>
  );
}
