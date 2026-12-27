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
          <p className="text-body-small text-text-primary/65">Username</p>
          <p className="truncate text-label-medium text-text-primary">
            {current ? `@${current}` : "Not set"}
          </p>
        </div>
        <button
          onClick={() => {
            setValue(current ?? "");
            setError(null);
            setEditing(true);
          }}
          className="shrink-0 rounded-lg border border-text-primary/[0.12] px-3.5 py-1.5 text-label-small text-text-primary/85 transition-colors hover:bg-text-primary/[0.05]"
        >
          {current ? "Change" : "Choose"}
        </button>
      </div>
    );
  }

  return (
    <form action={save} className="flex flex-col gap-2.5">
      <label
        htmlFor="username"
        className="text-body-small text-text-primary/65"
      >
        Username
      </label>
      <div className="flex items-center rounded-lg border border-text-primary/[0.15] bg-text-primary/[0.02] px-3 focus-within:border-text-primary/60">
        <span className="text-body-medium text-text-primary/60">@</span>
        <input
          id="username"
          name="username"
          value={value}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
          autoFocus
          autoComplete="off"
          maxLength={20}
          placeholder="your_handle"
          className="w-full bg-transparent px-1 py-2.5 text-body-medium text-text-primary placeholder:text-text-primary/60 focus:outline-none"
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-text-primary px-4 py-2 text-label-medium text-bg-primary transition hover:bg-text-primary/90 disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(false);
            setError(null);
          }}
          className="rounded-lg border border-text-primary/[0.08] px-4 py-2 text-label-small text-text-primary/70 transition hover:bg-text-primary/[0.04]"
        >
          Cancel
        </button>
      </div>
      <p className="text-body-small text-text-primary/65">
        3–20 characters — lowercase letters, numbers, or underscore.
      </p>
      {error && (
        <p role="alert" className="text-body-small text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
