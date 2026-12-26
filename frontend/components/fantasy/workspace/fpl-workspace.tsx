import type { FplSquad } from "@/lib/queries/fpl-team";
import { FplSquadAsOfNote } from "../fpl-pitch-notes";
import { FplMiniPitch } from "./fpl-mini-pitch";
import { FplReplacementWorkspace } from "./fpl-replacement-workspace";
import { FplWorkspaceBack, FplWorkspaceCompare } from "./workspace-controls";

/**
 * The replacements workspace (desktop): the squad small on the left, every
 * possible replacement on the right.
 *
 *   left   back · squad-as-of note · mini pitch · bench (folds) · head-to-head
 *   right  who and what he frees up · search, club, stretch · the table
 *
 * SERVER-RENDERED SHELL, CLIENT PANES. `FplTeamViews` receives this as a node,
 * so the squad behind the mini pitch is rendered here and never crosses into
 * the bundle; the right pane reads the selection and the bands in the browser.
 *
 * ONE COLUMN BELOW 1180px, as in the mockup. From 1180px it is a fixed-height
 * two-pane layout under the sticky header, each pane scrolling inside itself,
 * so the mini pitch and the comparison stay in view however far down the
 * table the reader goes.
 */
export function FplWorkspace({ squad }: { squad: FplSquad }) {
  return (
    <div
      className="mt-4 grid grid-cols-1 gap-6 md:mt-6 min-[1180px]:h-[calc(100dvh-var(--spacing-wc-ticker)-var(--spacing-header-desktop)-2rem)] min-[1180px]:grid-cols-[400px_minmax(0,1fr)]"
    >
      <div className="flex min-w-0 flex-col gap-4 min-[1180px]:overflow-y-auto min-[1180px]:overscroll-contain min-[1180px]:pb-2 min-[1180px]:pr-1">
        <FplWorkspaceBack />
        <FplSquadAsOfNote
          gameweek={squad.gameweek.id}
          latest={squad.latestGameweekId}
          nextDeadline={squad.nextDeadline}
          awaiting={squad.awaiting}
        />
        <FplMiniPitch xi={squad.xi} bench={squad.bench} />
        <FplWorkspaceCompare />
      </div>

      <div className="min-w-0 min-[1180px]:overflow-y-auto min-[1180px]:overscroll-contain min-[1180px]:pb-2 min-[1180px]:pr-1">
        <FplReplacementWorkspace />
      </div>
    </div>
  );
}
