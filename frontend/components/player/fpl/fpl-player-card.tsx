import { FplDossierBody } from "@/components/fantasy/dossier/player-dossier-panel";
import type { FplProfileCurrent } from "@/lib/queries/fpl-profile";
import type { FplPlayerDossier, FplSquadPlayer } from "@/lib/queries/fpl-team";
import { FplGwForm } from "./fpl-gw-form";
import { formHistory } from "./fpl-insights";

/**
 * The player page's FPL card, in the Fantasy flow's own design.
 *
 * IT IS THE DOSSIER, NOT A LOOKALIKE. The team page's "About the player" panel
 * (components/fantasy/dossier) is the FPL design we want everywhere, so this
 * renders that component rather than imitating it: the header, the signals,
 * the five-section spine and the position block are the same code, and stay
 * the same when the Fantasy flow changes. The viz API serves this same card
 * (lib/viz/player-fpl.ts), so what a creator embeds is what the page shows.
 *
 * NO SQUAD. The dossier describes one of a manager's fifteen, so it carries a
 * pick (captaincy, bench slot, live points). Here there is no manager: the
 * pick is built from the profile's own row with every pick-only field at its
 * neutral value, exactly as the signed-out /fantasy carousel does
 * (lib/queries/fantasy-showcase.ts). The row itself is the same
 * get_fpl_replacement_candidates row the dossier reads, already decorated with
 * the five-fixture run, so nothing is fetched twice.
 *
 * ONE SECTION THE DOSSIER DOES NOT HAVE: the gameweek-by-gameweek form chart,
 * which the old panel carried and a reader of a profile wants (a manager
 * looking at his own pick already sees the weeks on his pitch). It goes inside
 * the same card, styled as a dossier section. The chart keeps the league's
 * colours, scoped to its own section, so its "paid" marks still read as FPL's.
 */
export function dossierFromProfile(profile: FplProfileCurrent): FplPlayerDossier {
  const { row } = profile;
  const player: FplSquadPlayer = {
    ...row,
    position: 0,
    multiplier: 0,
    isCaptain: false,
    isViceCaptain: false,
    isStarter: false,
    isKnown: true,
    fixtures: row.fixtures.slice(0, 3),
    live: null,
    hasKickedOff: false,
  };
  return {
    player,
    row,
    event: profile.event,
    // FplProfileDefcon carries threshold, hits and points: the dossier's shape.
    defcon: profile.defcon,
  };
}

export function FplPlayerCard({ profile }: { profile: FplProfileCurrent }) {
  const history = formHistory(profile);
  return (
    <FplDossierBody dossier={dossierFromProfile(profile)} showReplacements={false} showProfileLink={false}>
      {history.length > 0 && (
        <section
          aria-label="Gameweek form"
          className="league-premier-league border-t border-text-primary/[0.06] px-4 pb-3 pt-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-eyebrow text-text-primary">Gameweek form</h3>
            <span className="text-stat-xs text-text-primary/30">
              {history.length} {history.length === 1 ? "gameweek" : "gameweeks"}
            </span>
          </div>
          <div className="mt-2">
            <FplGwForm history={history} roundsHit={profile.defcon?.roundsHit ?? []} />
          </div>
        </section>
      )}

      {/* The foot. Its height is the share button's (bottom right, on screen)
          and the export watermark's (bottom left, in a shared image): neither
          may sit on data. The stamp says how fresh the image is. */}
      <p className="flex h-12 items-center justify-center border-t border-text-primary/[0.06] text-eyebrow text-text-primary/40">
        FPL data · after GW{profile.event}
      </p>
    </FplDossierBody>
  );
}
