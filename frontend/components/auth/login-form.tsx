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
            className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-[14px] font-medium text-white transition hover:bg-white/[0.06]"
          >
            Continue with Google
          </button>
        </form>
        <form action={signInWithOAuth.bind(null, "apple")}>
          <input type="hidden" name="next" value={next} />
          <button
            type="submit"
            className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-[14px] font-medium text-white transition hover:bg-white/[0.06]"
          >
            Continue with Apple
          </button>
        </form>
      </div>

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-white/[0.06]" />
        <span className="text-[12px] uppercase tracking-wide text-white/40">
          or
        </span>
        <span className="h-px flex-1 bg-white/[0.06]" />
      </div>

      {/* Magic link */}
      {state.success ? (
        <p className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-[14px] text-white/80">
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
            className="w-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[14px] text-white placeholder:text-white/35 focus:border-white/20 focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-lg bg-white px-4 py-3 text-[14px] font-semibold text-black transition hover:bg-white/90 disabled:opacity-60"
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
