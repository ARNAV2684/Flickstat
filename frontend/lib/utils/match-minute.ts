/* Match minutes, placed by half.

   WhoScored numbers stoppage time on from the half's end: first-half stoppage
   runs to 50' and the second half starts again at 45'. So the minute alone
   cannot tell 45+3' from 48', or say which side of half-time 47' falls; the
   period ("FirstHalf" / "SecondHalf") decides. */

export type MatchPeriod = "FirstHalf" | "SecondHalf" | null | undefined;

interface Timed {
  minute: number;
  period?: MatchPeriod;
}

/** True for anything after half-time. Without a period, falls back to the minute. */
export function isSecondHalf(e: Timed): boolean {
  return e.period ? e.period === "SecondHalf" : e.minute > 45;
}

/** The minute as a timeline writes it: 45+2', 67', 90+4'. */
export function minuteLabel(e: Timed): string {
  if (e.period === "FirstHalf" && e.minute > 45) return `45+${e.minute - 45}'`;
  if (e.minute > 90) return `90+${e.minute - 90}'`;
  return `${e.minute}'`;
}

/** Where an event sits on a 0' to 90' strip, half-time in the middle.
 *  Stoppage time is pinned to the end of its half. */
export function stripPosition(e: Timed): number {
  const m = isSecondHalf(e) ? Math.min(Math.max(e.minute, 45), 90) : Math.min(e.minute, 45);
  return Math.max(0, Math.min(90, m));
}
