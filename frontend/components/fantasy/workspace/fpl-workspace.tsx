import type { FplSquad, FplSquadPlayer } from "@/lib/queries/fpl-team";
import { FplSquadAsOfNote } from "../fpl-pitch-notes";
import { FplPlayerCard } from "../fpl-player-card";
import { FplReplacementWorkspace } from "./fpl-replacement-workspace";
import type { SquadLine } from "./workspace-band";

/**
 * The server half of the replacements workspace: the squad, sorted into lines,
 * each player already drawn as a card.
 *
 * `FplTeamViews` receives this as a node, so the squad is rendered here and
 * never crosses into the bundle. The client half gets an id, a name and a
 * finished card per player, and decides which line to show.
 */

const LINES = [
  { key: "GKP", label: "Goalkeeper" },
  { key: "DEF", label: "Defence" },
  { key: "MID", label: "Midfield" },
  { key: "FWD", label: "Attack" },
] as const;

function line(key: string, label: string, players: FplSquadPlayer[]): SquadLine {
  return {
    key,
    label,
    players: players.map((p) => ({
      elementId: p.fpl_element_id,
      name: p.web_name,
      fullName: p.player_name ?? p.web_name,
      position: p.position_short,
      card: <FplPlayerCard player={p} interaction="select" row="price" />,
    })),
  };
}

export function FplWorkspace({ squad }: { squad: FplSquad }) {
  const lines = [
    ...LINES.map(({ key, label }) =>
      line(
        key,
        label,
        squad.xi.filter((p) => p.position_short === key),
      ),
    ),
    line("bench", "Bench", squad.bench),
  ].filter((l) => l.players.length > 0);

  return (
    // Padding, not a margin: the page scrolls to this view when it opens, and a
    // margin would collapse out of the box it scrolls to.
    <div className="pt-4">
      <FplReplacementWorkspace
        lines={lines}
        asOf={
          <FplSquadAsOfNote
            plain
            gameweek={squad.gameweek.id}
            latest={squad.latestGameweekId}
            nextDeadline={squad.nextDeadline}
            awaiting={squad.awaiting}
          />
        }
      />
    </div>
  );
}
