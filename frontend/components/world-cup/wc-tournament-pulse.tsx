/**
 * Short original write-up of where the tournament stands, right under the
 * hero. The homepage was otherwise 100% data widgets — no original prose —
 * which is the core of an AdSense "low value content" rejection. Manually
 * updated as the knockout rounds progress (same spirit as match recaps).
 */
export function WcTournamentPulse() {
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center md:mb-14">
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
        Where things stand
      </p>
      <p className="text-[13px] leading-relaxed text-text-primary/65 md:text-sm">
        Spain are through to the final. A disciplined defensive performance saw
        off France 2–0 in the first semi-final, and Spain now wait to find out
        who joins them — England and Argentina meet for the second spot, both
        sides having needed extra time to survive their own quarter-finals.
        It&apos;s been a tournament of surprises as much as favorites: Morocco
        reached a first-ever World Cup quarter-final, Egypt came within twelve
        minutes of knocking out the defending champions, and co-host USA&apos;s
        run ended in the round of 16 against a rampant Belgium. The third-place
        match is July 18, the final a day later.
      </p>
    </div>
  );
}
