import { WcProseBlock } from "./wc-prose-block";

/**
 * Original written recap for a finished match. Null until manually written
 * for that match (see project process notes) — renders nothing so the card
 * (and any ad unit placed near it) never shows against a blank match.
 * Collapsed by default (see WcProseBlock) so it doesn't push the stats/viz
 * below it down the page.
 */
export function WcMatchRecap({
  recap,
  homeColour,
  awayColour,
}: {
  recap: string | null;
  homeColour?: string;
  awayColour?: string;
}) {
  if (!recap) return null;

  return (
    <section>
      <WcProseBlock
        label="Match recap"
        expandLabel="Read full recap"
        collapsedHeight="4.5rem"
        text={recap}
        accentColorA={homeColour}
        accentColorB={awayColour}
      />
    </section>
  );
}
