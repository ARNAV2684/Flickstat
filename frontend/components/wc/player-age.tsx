"use client";

/**
 * Age from date of birth. Lives in a client component because the page is
 * statically prerendered with cacheComponents, which forbids reading the
 * current time (`new Date()`) in a Server Component. suppressHydrationWarning
 * covers the once-a-year birthday-boundary case where server/client differ.
 */
export function PlayerAge({ dob }: { dob: string }) {
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return <>—</>;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return <span suppressHydrationWarning>{age}</span>;
}
