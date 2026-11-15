import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { fplFlag } from "../fpl-squad-signals";
import { FplMiniDot, FplWorkspaceBench } from "./workspace-controls";

/**
 * The squad as dots, for the workspace's left pane.
 *
 * A SERVER COMPONENT, like the full pitch: the squad never enters the client
 * bundle. Each dot is handed its id, name, lifted kit colour and flag as plain
 * props, and `FplMiniDot` (client) does the selecting.
 *
 * Same turf and same row order as `FplPitch` — goalkeeper at the top — so the
 * reader recognises their team at a third of the size. No geometry beyond
 * flex rows: at this size the formation shape reads from the row counts.
 */

const ROW_ORDER = ["GKP", "DEF", "MID", "FWD"] as const;

function Dot({ player }: { player: FplSquadPlayer }) {
  const flag = fplFlag(player);
  return (
    <FplMiniDot
      elementId={player.fpl_element_id}
      name={player.web_name}
      colour={player.team_colour ? lightenIfVisible(player.team_colour) : null}
      isCaptain={player.isCaptain}
      flagText={flag?.text ?? null}
      flagOut={flag?.level === "out"}
    />
  );
}

export function FplMiniPitch({
  xi,
  bench,
}: {
  xi: FplSquadPlayer[];
  bench: FplSquadPlayer[];
}) {
  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label="Your starting eleven — choose a player to list his replacements"
        className="flex flex-col justify-between gap-3 rounded-[14px] border border-text-primary/[0.08] bg-(--fpl-turf) px-2 py-4 [--fpl-turf:color-mix(in_oklab,var(--color-bg-pitch)_26%,white)] dark:[--fpl-turf:color-mix(in_oklab,var(--color-bg-pitch)_58%,var(--color-greys-900))]"
      >
        {ROW_ORDER.map((position) => {
          const row = xi.filter((p) => p.position_short === position);
          if (row.length === 0) return null;
          return (
            <div key={position} className="flex justify-evenly">
              {row.map((p) => (
                <Dot key={p.fpl_element_id} player={p} />
              ))}
            </div>
          );
        })}
      </div>

      <FplWorkspaceBench count={bench.length}>
        {bench.map((p) => (
          <Dot key={p.fpl_element_id} player={p} />
        ))}
      </FplWorkspaceBench>
    </div>
  );
}
