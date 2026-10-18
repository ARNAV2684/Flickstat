import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The shell every non-squad state renders through.
 *
 * THREE OF THE FOUR STATES ARE NOT ERRORS, and the design has to say so. Only
 * `unavailable` is a failure; "you haven't linked a team" and "the deadline
 * hasn't passed" are ordinary, expected places to be, and dressing them in the
 * red-and-warning-triangle language of a crash teaches the user to distrust a
 * page that is working correctly. So the tone is set per state by `variant`:
 * `neutral` for the two expected ones, `alert` for the two that need the user
 * to do something.
 *
 * EVERY STATE OFFERS A WAY OUT. A dead end is the actual failure mode here —
 * the pre-Phase-6 version of this page rendered "we can't find that team" with
 * no link to the form that would fix it, which leaves the user with a correct
 * diagnosis and nothing to do about it. Hence `cta` and `children`: a link, a
 * countdown, or a retry button, but never just a sentence.
 *
 * Sized to the pitch's own column rather than the full page. Centred prose that
 * runs the width of a 1800px container is unreadable, and the notice replaces
 * the pitch, so the pitch's measure is the right one.
 */
export function FplStateNotice({
  eyebrow,
  title,
  body,
  cta,
  variant = "neutral",
  children,
}: {
  /** Mono micro-label above the heading — which state this is, in two words. */
  eyebrow: string;
  title: string;
  body: string;
  cta?: { href: string; label: string };
  variant?: "neutral" | "alert";
  /** A countdown, a retry button — whatever this particular state offers. */
  children?: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-md px-4 py-10 text-center md:py-16">
      <p
        className={`mb-2.5 font-mono text-[11px] font-bold uppercase tracking-[2.5px] ${
          variant === "alert" ? "text-result-loss/80" : "text-orange-400 dark:text-orange-500/70"
        }`}
      >
        {eyebrow}
      </p>

      <h1 className="text-[22px] font-black tracking-tight text-text-primary/90 md:text-[26px]">
        {title}
      </h1>

      <p className="mx-auto mt-3 max-w-sm text-[14px] leading-relaxed text-text-primary/45">
        {body}
      </p>

      {children && <div className="mt-6">{children}</div>}

      {cta && (
        <Link
          href={cta.href}
          className="mt-6 inline-block cursor-pointer rounded-lg bg-text-primary px-5 py-2.5 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          {cta.label}
        </Link>
      )}
    </section>
  );
}
