"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useFplSelection } from "../replacements/selection-context";

/**
 * Swaps the page between the team view and the replacements workspace.
 *
 * BOTH ARE SERVER-RENDERED NODES, handed in as props — the same pattern as
 * `FplCardSelect` and the dossier column — so the squad never crosses into
 * the client bundle and nothing here re-renders it.
 *
 * THE TEAM VIEW STAYS MOUNTED, HIDDEN. The rail's state (an open term note,
 * a comparison, the band it already holds) is still there when the reader
 * comes back. The workspace mounts on open and unmounts on close: it is heavy
 * (a list of a few hundred players) and has nothing worth keeping once closed beyond what
 * the shared caches keep anyway.
 *
 * WHERE THE READER ENDS UP:
 *   open    the page scrolls to the workspace and focus moves to its heading
 *           (or the pane itself while the band is still loading)
 *   close   the page scrolls back to where it was and focus returns to what
 *           opened it — normally the rail's "See all replacement options",
 *           or the selected card if that button has been redrawn since (the
 *           reader switched player in here)
 *
 * ESCAPE IS "BACK TO TEAM", after an open term note (its own capture-phase
 * listener stops the key) and a filled search box (which empties itself). It
 * no longer clears a comparison first: the workspace always shows somebody, so
 * that press looked like it swapped him for a stranger. Whoever was chosen is
 * still being compared in the rail afterwards. Keys another control has
 * already handled (`defaultPrevented`) are left alone.
 */
export function FplTeamViews({
  team,
  workspace,
}: {
  team: ReactNode;
  workspace: ReactNode;
}) {
  const {
    workspaceOpen,
    closeWorkspace,
    workspaceReturnRef,
  } = useFplSelection();
  const teamRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(workspaceOpen);

  useEffect(() => {
    if (wasOpen.current === workspaceOpen) return;
    wasOpen.current = workspaceOpen;

    if (workspaceOpen) {
      const el = workspaceRef.current;
      if (!el) return;
      el.scrollIntoView({ block: "start" });
      const heading = el.querySelector<HTMLElement>("[data-workspace-heading]");
      (heading ?? el).focus({ preventScroll: true });
      return;
    }

    const back = workspaceReturnRef.current;
    if (back) {
      window.scrollTo({ top: back.scrollY });
      const target = back.focus?.isConnected
        ? back.focus
        : teamRef.current?.querySelector<HTMLElement>(
            '[data-fpl-pitch] [aria-pressed="true"]',
          );
      target?.focus({ preventScroll: true });
    }
  }, [workspaceOpen, workspaceReturnRef]);

  useEffect(() => {
    if (!workspaceOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      closeWorkspace();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [workspaceOpen, closeWorkspace]);

  return (
    <>
      <div ref={teamRef} hidden={workspaceOpen}>
        {team}
      </div>
      {workspaceOpen && (
        <div
          ref={workspaceRef}
          role="region"
          aria-label="Replacements workspace"
          tabIndex={-1}
          className="scroll-mt-(--spacing-header-desktop) animate-fade-in focus:outline-none motion-reduce:animate-none!"
        >
          {workspace}
        </div>
      )}
    </>
  );
}
