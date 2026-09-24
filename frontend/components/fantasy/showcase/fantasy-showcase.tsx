import { CompareFplSection } from "@/components/compare/fpl/compare-fpl-section";
import { FplPitch } from "@/components/fantasy/fpl-pitch";
import {
  FplSquadBench,
  FplSquadXI,
} from "@/components/fantasy/fpl-squad-layout";
import { FplDossierBody } from "@/components/fantasy/dossier/player-dossier-panel";
import { getFantasyShowcase } from "@/lib/queries/fantasy-showcase";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { resolveCompareColours } from "@/lib/utils/compare-colours";
import { ShowcaseCarousel, type ShowcaseSlide } from "./showcase-carousel";

/**
 * The three slides — a squad, a head-to-head, a dossier — built from live data
 * and handed to the client carousel as server-rendered previews.
 *
 * NO GAME BRAND NAME ON THIS SURFACE, by decision. The copy says what the
 * tools do, never whose game they are for.
 *
 * Returns null when the showcase data cannot be built, and the page then
 * renders without a carousel rather than with an empty frame.
 */
export async function FantasyShowcase() {
  const showcase = await getFantasyShowcase();
  if (!showcase) return null;

  const { squad, compare, dossier } = showcase;

  const slides: ShowcaseSlide[] = [
    {
      key: "team",
      eyebrow: "Your team",
      title: "Your squad, on the pitch",
      blurb:
        "Connect your team once and see all fifteen laid out with their next three fixtures: who plays, who sits and who has the kind run.",
      preview: (
        // Width-capped so the WHOLE pitch fits the frame: the point of this
        // slide is the complete squad, so nothing may be faded out of it.
        <div className="mx-auto w-full max-w-[222px] md:max-w-[244px]">
          <FplPitch bench={<FplSquadBench bench={squad.bench} />}>
            <FplSquadXI xi={squad.xi} />
          </FplPitch>
        </div>
      ),
    },
  ];

  if (compare) {
    // The same colour resolution the compare page itself uses, so the preview
    // is exactly what the reader will get there.
    const a = squad.xi
      .concat(squad.bench)
      .find((p) => p.lens_player_id === compare.lensIdA);
    const b = squad.xi
      .concat(squad.bench)
      .find((p) => p.lens_player_id === compare.lensIdB);
    const { cA, cB } = resolveCompareColours(
      a?.team_colour ? lightenIfVisible(a.team_colour) : null,
      b?.team_colour ? lightenIfVisible(b.team_colour) : null,
      null,
    );
    slides.push({
      key: "compare",
      eyebrow: "Head to head",
      title: "Two players, one decision",
      blurb:
        "Put any two players side by side: form week by week, the fixtures read against what actually costs them points, and the club behind each one.",
      preview: (
        <CompareFplSection
          lensIdA={compare.lensIdA}
          lensIdB={compare.lensIdB}
          cA={cA}
          cB={cB}
          preview
        />
      ),
    });
  }

  slides.push({
    key: "dossier",
    eyebrow: "Every player",
    title: "Everything on one player",
    blurb:
      "Tap anyone in your squad for the full read: availability, returns, price and ownership trends, the run ahead, and the numbers that matter for his position.",
    preview: <FplDossierBody dossier={dossier} showReplacements={false} />,
  });

  return <ShowcaseCarousel slides={slides} />;
}
