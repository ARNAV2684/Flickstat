"use client";

import { useActionState } from "react";
import {
  signInWithMagicLink,
  signInWithOAuth,
  type AuthFormState,
} from "@/app/(auth)/actions";

const initialState: AuthFormState = {};

export function LoginForm({
  providerError,
  next = "/",
}: {
  providerError?: string;
  next?: string;
}) {
  const [state, action, pending] = useActionState(
    signInWithMagicLink,
    initialState,
  );

  return (
    <div className="flex w-full flex-col gap-5">
      {/* OAuth */}
      <div className="flex flex-col gap-3">
        <form action={signInWithOAuth.bind(null, "google")}>
          <input type="hidden" name="next" value={next} />
          <button
            type="submit"
            className="w-full rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.03] px-4 py-3 text-[14px] font-medium text-text-primary transition hover:bg-text-primary/[0.06]"
          >
            Continue with Google
          </button>
        </form>
      </div>

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-text-primary/[0.06]" />
        <span className="text-[12px] uppercase tracking-wide text-text-primary/40">
          or
        </span>
        <span className="h-px flex-1 bg-text-primary/[0.06]" />
      </div>

      {/* Magic link */}
      {state.success ? (
        <p className="rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.03] px-4 py-3 text-[14px] text-text-primary/80">
          Check your inbox — we sent you a sign-in link.
        </p>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={next} />
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            placeholder="you@email.com"
            className="w-full rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-4 py-3 text-[14px] text-text-primary placeholder:text-text-primary/35 focus:border-text-primary/20 focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-lg bg-text-primary px-4 py-3 text-[14px] font-semibold text-black transition hover:bg-text-primary/90 disabled:opacity-60"
          >
            {pending ? "Sending…" : "Email me a link"}
          </button>
        </form>
      )}

      {(state.error || providerError) && (
        <p className="text-[13px] text-red-400">
          {state.error ?? providerError}
        </p>
      )}
    </div>
  );
}
