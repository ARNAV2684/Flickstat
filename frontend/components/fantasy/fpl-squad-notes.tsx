import Link from "next/link";
import type { FplSquadPlayer } from "@/lib/queries/fpl-team";

/**
 * The column on the other side of the pitch: who is flagged, and who is
 * carrying the squad.
 *
 * BOTH PANELS ARE DERIVED, NOT FETCHED. Every field they read — `status`,
 * `news`, `total_points`, `form`, `ownership`, `price` — is already on the
 * fifteen rows the pitch was built from. A panel beside the main event has to
 * be free, or it is spending the user's page load on something they did not
 * come for.
 *
 * THE FLAG LIST IS THE USEFUL HALF, and it is deliberately first. A card on the
 * pitch can only afford a coloured dot and a tooltip; a tooltip is invisible on
 * touch, unreachable by keyboard on a non-focusable span, and impossible to
 * scan across fifteen players. FPL's `news` string ("Knock - 75% chance of
 * playing") is the actually actionable text on this whole page and it had
 * nowhere to be read. Here it is, in full, for every flagged pick.
 *
 * IT DISAPPEARS WHEN THERE IS NOTHING TO SAY. An empty "Flags" panel with a
 * cheerful "all clear" is a panel that trains the user to ignore the space it
 * occupies — so on a clean squad the section is not rendered and the leaders
 * panel moves up.
 */

/** `a` = available. Anything else is worth surfacing. */
const FLAG_TONE: Record<string, { label: string; dot: string }> = {
  d: { label: "Doubtful", dot: "bg-result-draw" },
  i: { label: "Injured", dot: "bg-result-loss" },
  s: { label: "Suspended", dot: "bg-result-loss" },
  u: { label: "Unavailable", dot: "bg-text-primary/40" },
  n: { label: "Not in squad", dot: "bg-text-primary/40" },
};

function PlayerName({ player }: { player: FplSquadPlayer }) {
  const name = <span className="truncate font-semibold">{player.web_name}</span>;
  if (!player.slug) return name;
  return (
    <Link
      href={`/player/${player.slug}`}
      className="cursor-pointer truncate font-semibold transition-colors hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
    >
      {player.web_name}
    </Link>
  );
}

function Flags({ players }: { players: FplSquadPlayer[] }) {
  const flagged = players.filter((p) => p.status !== "a");
  if (flagged.length === 0) return null;

  return (
    <section
      aria-label="Flagged players"
      className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3.5"
    >
      <h2 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        Flags · {flagged.length}
      </h2>

      <ul className="divide-y divide-text-primary/[0.05]">
        {flagged.map((p) => {
          const tone = FLAG_TONE[p.status];
          return (
            <li key={p.fpl_element_id} className="py-2">
              <div className="flex items-center gap-2 text-[13px] text-text-primary/85">
                <span
                  aria-hidden="true"
                  className={`size-2 shrink-0 rounded-full ${tone?.dot ?? "bg-text-primary/40"}`}
                />
                <PlayerName player={p} />
                {/* The status word, so the dot's colour is never the only cue. */}
                <span className="ml-auto shrink-0 font-mono text-[10.5px] font-bold uppercase tracking-[1px] text-text-primary/40">
                  {tone?.label ?? p.status}
                </span>
              </div>
              {p.news && (
                <p className="mt-1 pl-4 text-[12px] leading-snug text-text-primary/45">
                  {p.news}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The best in the squad on one axis, or null if nobody has a value for it. */
function best(
  players: FplSquadPlayer[],
  value: (p: FplSquadPlayer) => number | null,
): { player: FplSquadPlayer; value: number } | null {
  let top: { player: FplSquadPlayer; value: number } | null = null;
  for (const p of players) {
    // Placeholder picks carry zeroes for every stat — including them would name
    // an unresolved player as the squad's leader on a tie at 0.
    if (!p.isKnown) continue;
    const v = value(p);
    if (v === null) continue;
    if (!top || v > top.value) top = { player: p, value: v };
  }
  return top;
}

function Leader({
  label,
  entry,
  format,
}: {
  label: string;
  entry: { player: FplSquadPlayer; value: number } | null;
  format: (v: number) => string;
}) {
  if (!entry) return null;
  return (
    <li className="flex items-baseline justify-between gap-3 py-2 text-[13px] text-text-primary/85">
      <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        {label}
      </span>
      <span className="flex min-w-0 items-baseline gap-2">
        <PlayerName player={entry.player} />
        <span className="shrink-0 font-mono text-[12.5px] tabular-nums text-text-primary/50">
          {format(entry.value)}
        </span>
      </span>
    </li>
  );
}

function Leaders({ players }: { players: FplSquadPlayer[] }) {
  // `form` and `ownership` arrive as numerics and can be null; `Number()` on a
  // null would give 0 and quietly invent a leader, so they are guarded.
  const points = best(players, (p) => p.total_points);
  const form = best(players, (p) => (p.form === null ? null : Number(p.form)));
  const owned = best(players, (p) => (p.ownership === null ? null : Number(p.ownership)));
  const priciest = best(players, (p) => p.price);

  if (!points && !form && !owned && !priciest) return null;

  return (
    <section
      aria-label="Squad leaders"
      className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3.5"
    >
      <h2 className="mb-1 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        Squad leaders
      </h2>
      <ul className="divide-y divide-text-primary/[0.05]">
        <Leader label="Points" entry={points} format={(v) => `${v}`} />
        <Leader label="Form" entry={form} format={(v) => v.toFixed(1)} />
        <Leader label="Owned" entry={owned} format={(v) => `${v.toFixed(1)}%`} />
        {/* `price` is a plain number, so 5 renders as "£5" without toFixed. */}
        <Leader label="Priciest" entry={priciest} format={(v) => `£${v.toFixed(1)}m`} />
      </ul>
    </section>
  );
}

export function FplSquadNotes({ players }: { players: FplSquadPlayer[] }) {
  return (
    <div className="flex flex-col gap-4">
      <Flags players={players} />
      <Leaders players={players} />
    </div>
  );
}
