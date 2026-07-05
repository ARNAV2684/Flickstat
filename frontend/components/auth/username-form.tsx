"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setUsername } from "@/lib/actions/profile";

export function UsernameForm({
  suggested,
  next,
}: {
  suggested: string;
  next: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(suggested);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await setUsername(formData);
      if (res.ok) {
        router.replace(next);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <form action={submit} className="flex flex-col gap-3">
      <div className="flex items-center rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 focus-within:border-text-primary/20">
        <span className="text-[14px] text-text-primary/35">@</span>
        <input
          name="username"
          value={value}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
          autoFocus
          autoComplete="off"
          maxLength={20}
          className="w-full bg-transparent px-1 py-3 text-[14px] text-text-primary placeholder:text-text-primary/35 focus:outline-none"
          placeholder="your_handle"
        />
      </div>
      <p className="text-[12px] text-text-primary/40">
        This is how you&apos;ll appear on the leaderboard. 3–20 characters —
        lowercase letters, numbers, or underscore.
      </p>
      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg bg-text-primary px-4 py-3 text-[14px] font-semibold text-black transition hover:bg-text-primary/90 disabled:opacity-60"
      >
        {isPending ? "Saving…" : "Claim username"}
      </button>
      {error && <p className="text-[13px] text-red-400">{error}</p>}
    </form>
  );
}
