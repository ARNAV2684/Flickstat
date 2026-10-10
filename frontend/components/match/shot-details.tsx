"use client";

import Image from "next/image";
import { BODY_LABELS, SITUATION_LABELS, classifyZone } from "@/lib/utils/shot-map";
import { OWN_GOAL_COL } from "@/lib/utils/shot-map-view";
import { Glyph, clampX, clampY, ink, outcomeText, tint, type Entry } from "./shot-map-encoding";

/** Understat's last-action tokens are CamelCase ("TakeOn", "Throughball"). */
function actionLabel(a: string | null | undefined): string | null {
  if (!a || a === "None") return null;
  if (a === "Throughball") return "Through ball";
  const spaced = a.replace(/([a-z])([A-Z])/g, "$1 $2");
  return spaced.charAt(0) + spaced.slice(1).toLowerCase();
}

/**
 * The match shot map's docked detail panel. Sits beside the pitch on a wide
 * card and under it on a narrow one — either way it never covers the shots,
 * which is the whole point of replacing the floating tooltip.
 *
 * The prev / next buttons step through the visible shots in match order;
 * `position` is the selected shot's index among them (-1 when none is).
 */
export function ShotDetails({
  entry,
  gk,
  position,
  count,
  onStep,
}: {
  entry: Entry | null;
  /** Opposing starting keeper, for "Saved by …". */
  gk: string | null;
  position: number;
  count: number;
  onStep: (dir: 1 | -1) => void;
}) {
  const goal = entry?.kind === "goal";
  const s = entry?.s;

  const rows = (
    s
      ? [
          { k: "Situation", v: SITUATION_LABELS[s.situation] ?? s.situation },
          { k: "Body part", v: BODY_LABELS[s.shot_type] ?? s.shot_type },
          { k: "Zone", v: classifyZone(clampX(s.x), clampY(s.y)) },
          { k: "Last action", v: actionLabel(s.last_action) },
        ]
      : []
  ).filter((r): r is { k: string; v: string } => Boolean(r.v));

  return (
    <div
      className="flex shrink-0 flex-col gap-3 rounded-[10px] px-3.5 py-3"
      style={{
        border: `1px solid ${goal ? tint(entry!.colour, 35) : ink(0.07)}`,
        background: goal ? tint(entry!.colour, 6) : ink(0.015),
        transition: "background-color 200ms ease, border-color 200ms ease",
      }}
    >
      <div aria-live="polite" aria-atomic="true">
        {entry && s ? (
          <div key={entry.id} className="flex flex-col gap-2.5 animate-in fade-in duration-200 motion-reduce:animate-none">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full"
                style={{ background: ink(0.06), boxShadow: `inset 0 0 0 1.5px ${entry.colour}` }}
              >
                {s.player_photo_url ? (
                  <Image
                    src={s.player_photo_url}
                    alt=""
                    width={40}
                    height={40}
                    className="h-full w-full object-cover object-top"
                    // unoptimized routes through Supabase directly (which sends
                    // CORS) instead of /_next/image (which doesn't), and
                    // crossOrigin keeps the photo clean for html-to-image when
                    // the card is shared with a shot selected.
                    unoptimized
                    crossOrigin="anonymous"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-[13px] font-extrabold text-text-primary/60">
                    {(s.player_name || "?").charAt(0)}
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[14px] font-extrabold leading-tight text-text-primary/90">
                  {s.player_name || "Unknown player"}
                </span>
                <span className="truncate text-[12px] text-text-primary/60">
                  {entry.team} · {s.minute}&apos;
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Glyph kind={entry.kind} colours={[entry.kind === "own" ? OWN_GOAL_COL : entry.colour]} />
              <span className="min-w-0 truncate text-[13px] font-extrabold text-text-primary/90">
                {outcomeText(entry, gk)}
              </span>
              <div className="flex-1" />
              <span className="shrink-0 font-mono text-[15px] font-black tabular-nums text-text-primary/90">
                {entry.xg.toFixed(2)}
              </span>
              <span className="shrink-0 text-[12px] text-text-primary/60">xG</span>
            </div>

            {rows.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-3 gap-y-[7px]">
                {rows.map((r) => (
                  <div key={r.k} className="flex min-w-0 items-baseline justify-between gap-2">
                    <dt className="shrink-0 font-mono text-[11px] uppercase tracking-[0.08em] text-text-primary/50">
                      {r.k}
                    </dt>
                    <dd className="truncate text-right text-[12px] font-semibold text-text-primary/85">{r.v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <span className="text-[14px] font-extrabold text-text-primary/90">
              <span className="hidden [@media(hover:hover)]:inline">Hover a shot</span>
              <span className="[@media(hover:hover)]:hidden">Tap a shot</span>
            </span>
            <span className="text-[12px] leading-snug text-text-primary/60">
              Step through every attempt in match order, or pick a team to see only its shots.
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: ink(0.06) }}>
        <StepButton dir={-1} disabled={count === 0 || position === 0} onStep={onStep} />
        <span className="font-mono text-[12px] tabular-nums text-text-primary/60">
          {position >= 0 ? `${position + 1} of ${count}` : `${count} ${count === 1 ? "shot" : "shots"}`}
        </span>
        <StepButton dir={1} disabled={count === 0 || position === count - 1} onStep={onStep} />
      </div>
    </div>
  );
}

function StepButton({ dir, disabled, onStep }: { dir: 1 | -1; disabled: boolean; onStep: (d: 1 | -1) => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onStep(dir)}
      aria-label={dir === 1 ? "Next shot" : "Previous shot"}
      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full outline-none transition-colors duration-150 hover:bg-text-primary/[0.06] focus-visible:ring-2 focus-visible:ring-text-primary/30 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
      style={{ border: `1px solid ${ink(0.12)}` }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-text-primary/75" aria-hidden>
        <path d={dir === 1 ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
      </svg>
    </button>
  );
}
