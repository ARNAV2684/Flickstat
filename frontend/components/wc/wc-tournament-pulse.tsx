import { WcProseBlock } from "./wc-prose-block";

/**
 * Short original write-up of where the tournament stands, right under the
 * hero. The homepage was otherwise 100% data widgets — no original prose —
 * which is the core of an AdSense "low value content" rejection. Collapsed
 * by default (see WcProseBlock) so it doesn't push the cards below it down
 * the page; the full text still ships in the server-rendered HTML either
 * way. Manually updated as the knockout rounds progress (same spirit as
 * match recaps).
 */
export function WcTournamentPulse() {
  return (
    <div className="mx-auto mb-10 max-w-2xl md:mb-14">
      <WcProseBlock
        label="Where things stand"
        expandLabel="Read more"
        collapsedHeight="3.4rem"
        text={
          "The final is set. Spain are through after shutting out France 2–0 " +
          "in the first semi, and now face Argentina at MetLife Stadium on " +
          "July 19 — a rematch of tournament favorites, and a shot for " +
          "Argentina to defend the title they won in 2022. Argentina's route " +
          "was the harder one: England led through Anthony Gordon's " +
          "55th-minute strike and defended it deep into the second half, " +
          "until Enzo Fernández and Lautaro Martínez scored twice in five " +
          "second-half minutes, both created by Lionel Messi, to complete " +
          "the turnaround. It's been a tournament of surprises as much as " +
          "favorites — Morocco reached a first-ever World Cup quarter-final, " +
          "Egypt came within twelve minutes of knocking out the defending " +
          "champions, and co-host USA's run ended in the round of 16 " +
          "against a rampant Belgium. France and England play for third " +
          "place on July 18, one day before the final."
        }
      />
    </div>
  );
}
