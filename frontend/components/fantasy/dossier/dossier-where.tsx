/**
 * WHERE HE PLAYS — his channel against his side's.
 *
 * THE ONE BLOCK ON THIS PANEL THAT IS NOT ABOUT HIM ALONE. Everything else
 * here describes the player in isolation; this asks whether his output and his
 * team's shape point the same way. Arsenal put 43% of their final-third
 * touches down the right and Saka takes 83% of his there — he is not a
 * passenger on their best lane, he is the lane. Haaland is central for 72% of
 * his while City are wide for 74% of theirs, which is not a mismatch but a
 * supply line: when their width goes missing, so does his xG.
 *
 *
 * TEAM AND PLAYER ARE THE SAME MEASUREMENT AT TWO SCALES, AND MUST STAY THAT
 * WAY. Two bars on one axis is a promise that they are comparable. The first
 * draft of this used final-third ENTRIES for the team (a successful pass
 * ending past x=66.67) and the same for the player, which works for a creator
 * and collapses for a striker: Haaland has under sixty final-third passes in a
 * season, because a nine is the DESTINATION of an entry rather than its
 * author. Final-third TOUCHES work for every outfield position and sum
 * cleanly to the club, so both rails are one metric. If you ever change what
 * the player bar counts, change the team bar in the same commit or delete the
 * comparison.
 *
 * THERE IS NO GOALKEEPER VARIANT, AND THAT IS A FINDING RATHER THAN A GAP.
 * Raya's saves span WhoScored y 42.8–55.6 with 85% in the middle band, so a
 * left/centre/right split for a keeper is three near-identical bars dressed as
 * an insight. `zone` is simply null for GKP and the section does not render.
 *
 * EMPHASIS IS BRIGHTNESS, NEVER THE ACCENT. The accent is the page's "do this"
 * colour and this panel commits to facts over verdicts — the same reason the
 * signals strip has no SELL badge. A lane lit in brand orange reads as a
 * recommendation; a lane lit a step brighter than its neighbours reads as
 * "this is the big number", which is all it is.
 *
 * A FOUR-POINT LEAD IS THE THRESHOLD FOR CALLING ONE AT ALL. Three shares sum
 * to 100 and therefore sit near 33 apiece, so a two-point edge is noise.
 * Saliba's 43/43 between centre and right is a genuine tie and correctly gets
 * no emphasis and no directional sentence.
 */

/**
 * The channel split, team and player, as percentages that each sum to ~100.
 *
 * TUPLES ARE ORDERED LEFT, CENTRE, RIGHT — the team's own left, which is what
 * `end_y > 66.67` means in WhoScored's frame and what migration 0018 already
 * uses for the World Cup flank card. Keep the two conventions identical or the
 * same club will lean opposite ways on two pages of this app.
 *
 * THIS TYPE LIVES HERE ONLY UNTIL THE RPC EXISTS. It belongs beside
 * `FplPlayerDossier` in `lib/queries/fpl-team.ts` the moment there is a query
 * producing it; it is here now so the component has something to be typed
 * against without inventing a fetch that does not resolve.
 */
export interface FplDossierZone {
  /**
   * Which half the channels describe. `attack` is final-third touches,
   * `defence` is own-half defensive actions — a centre back's useful read is
   * which side of his own box he covers, not where he turns up in theirs.
   */
  kind: "attack" | "defence";
  /** The club's short name, for the legend. "ARS". */
  teamShort: string;
  /** Left, centre, right — the club's share. */
  team: readonly [number, number, number];
  /** Left, centre, right — his share. */
  player: readonly [number, number, number];
  /** Touches (or actions) behind HIS split. The gate, and the honesty line. */
  playerSample: number;
  /** Touches behind the club's split. */
  teamSample: number;
  /** "2025/26". Shown always, because it is not always the current season. */
  season: string;
  /**
   * True when `season` is a PREVIOUS season because this one is too thin.
   *
   * NOT COSMETIC. Three gameweeks into a season a player-level split rests on
   * roughly forty touches and one game pinned wide swings it ten points. The
   * caller falls back rather than plotting noise, and the panel has to say so
   * — a stale number presented as a current one is the failure mode this whole
   * block would otherwise introduce.
   */
  isFallback: boolean;
}

const CHANNELS = ["Left", "Centre", "Right"] as const;
const CHANNEL_WORDS = ["left", "centre", "right"] as const;

/** A lane leads only if it clears the next by this much. See the docblock. */
const CLEAR_BY = 4;
/** At or above this central share, he is an occupant rather than a carrier. */
const CENTRAL = 50;

function lead(split: readonly [number, number, number]) {
  const idx = split.indexOf(Math.max(...split));
  const rest = split.filter((_, i) => i !== idx);
  return { idx, clear: split[idx] - Math.max(...rest) >= CLEAR_BY };
}

/**
 * The sentence under the bars, derived rather than written.
 *
 * HAND-WRITTEN COPY WAS THE ALTERNATIVE AND DOES NOT SCALE — there are ~600
 * players in the pool and the panel opens on any of the fifteen a manager
 * owns. Derivation means the sentence can only ever say what the two splits
 * actually show, which is also the reason it never says "buy" or "sell": the
 * inputs cannot support it.
 */
function channelSentence(zone: FplDossierZone, name: string): string {
  const { team, player, teamShort, kind } = zone;
  const noun = kind === "attack" ? "final-third touches" : "own-half actions";
  const t = lead(team);
  const p = lead(player);

  // A central forward is the finish on someone else's delivery, so the useful
  // read is the SUPPLY, not the overlap. Attack only: a centre back sitting
  // centrally is just a centre back.
  if (kind === "attack" && player[1] >= CENTRAL) {
    const wide = team[0] + team[2];
    return `${teamShort} build wide — ${wide}% of their ${noun} go down a flank. ${name} is central for ${player[1]}% of his, so he finishes what the width creates rather than making it. His returns track their delivery.`;
  }

  if (!p.clear) {
    return `${name} spreads his ${noun} evenly across the pitch — no lane takes more than ${Math.max(...player)}% of them. There is no side to match him against ${teamShort}'s shape.`;
  }

  if (t.clear && p.idx === t.idx) {
    return `${teamShort}'s busiest lane is the ${CHANNEL_WORDS[t.idx]} — ${team[t.idx]}% of their ${noun}. ${name} takes ${player[p.idx]}% of his there. He is on the side they already lean on.`;
  }

  if (t.clear) {
    return `${teamShort} lean ${CHANNEL_WORDS[t.idx]} (${team[t.idx]}%), but ${name} works the ${CHANNEL_WORDS[p.idx]} — ${player[p.idx]}% of his ${noun}, against ${team[p.idx]}% for the side as a whole. He is their second road, not their first.`;
  }

  return `${teamShort} spread their ${noun} evenly. ${name} does not — ${player[p.idx]}% of his come down the ${CHANNEL_WORDS[p.idx]}, so he is the one committing a balanced side to a side.`;
}

export function FplDossierWhere({
  zone,
  playerName,
}: {
  /** Null for goalkeepers, and whenever there is too little to plot. */
  zone: FplDossierZone | null;
  /** Short name — "Saka" reads better mid-sentence than "Bukayo Saka". */
  playerName: string;
}) {
  if (!zone) return null;

  const heading = zone.kind === "attack" ? "Attacking channel" : "Where he defends";
  const unit = zone.kind === "attack" ? "touches" : "actions";
  const ld = lead(zone.player);

  return (
    <section
      aria-label={heading}
      className="border-t border-text-primary/[0.06] px-4 pb-4 pt-3"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          {heading}
        </h3>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-text-primary/25">
          {zone.playerSample.toLocaleString()} {unit} · {zone.season}
        </span>
      </div>

      {/* The fallback line is prose, not a badge. "Showing last season" is a
          caveat on every number below it, and a 9px pill in the corner is how
          you get someone to read a 2025/26 split as this week's form. */}
      {zone.isFallback && (
        <p className="mt-1.5 text-[12.5px] leading-snug text-text-primary/40">
          Too little of this season to plot yet — this is {zone.season}.
        </p>
      )}

      {/* Legend. Which rail is which has to be said once; the rows below carry
          no labels of their own beyond the channel name. */}
      <div className="mt-3 flex items-center justify-end gap-3">
        <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/30">
          <span
            aria-hidden="true"
            className="h-[5px] w-3 rounded-[1px] bg-text-primary/25"
          />
          {zone.teamShort}
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/50">
          <span
            aria-hidden="true"
            className="h-[5px] w-3 rounded-[1px] bg-text-primary/70"
          />
          Him
        </span>
      </div>

      {/* CAPPED, UNLIKE EVERY OTHER GRID IN THIS PANEL. The rest get shorter
          as the column gets wider; a bar chart just gets a longer bar, and a
          1200px rail encoding "43%" is harder to read than a 500px one, not
          easier. Width past this point goes to the sentence below instead. */}
      <dl className="mt-2 max-w-[560px]">
        {CHANNELS.map((channel, i) => {
          const on = ld.clear && ld.idx === i;
          return (
            <div key={channel} className="flex items-center gap-3 py-1.5">
              <dt
                className={`w-[52px] shrink-0 font-mono text-[11px] font-bold uppercase tracking-[1.2px] ${
                  on ? "text-text-primary/75" : "text-text-primary/35"
                }`}
              >
                {channel}
              </dt>

              {/* Two rails on one 0–100 scale with a tick at the even split.
                  Raw bar length means little when three shares must total 100
                  — it is the distance from the 33% tick that carries the
                  reading, which is why the tick is drawn and not implied. */}
              <div
                aria-hidden="true"
                className="relative min-w-0 flex-1"
                // `relative` + an absolutely positioned tick rather than a
                // background gradient, so the tick sits ON TOP of both fills
                // and stays visible when a bar runs past it.
              >
                <div className="h-[6px] overflow-hidden rounded-[2px] bg-text-primary/[0.06]">
                  <div
                    className="h-full rounded-[2px] bg-text-primary/25"
                    style={{ width: `${zone.team[i]}%` }}
                  />
                </div>
                <div className="mt-[3px] h-[6px] overflow-hidden rounded-[2px] bg-text-primary/[0.06]">
                  <div
                    className={`h-full rounded-[2px] ${
                      on ? "bg-text-primary/70" : "bg-text-primary/35"
                    }`}
                    style={{ width: `${zone.player[i]}%` }}
                  />
                </div>
                <span className="absolute inset-y-[-1px] left-1/3 w-px bg-text-primary/20" />
              </div>

              {/* The numbers ARE the accessible content — the bars above are
                  aria-hidden, so this pair has to read on its own. */}
              <dd className="m-0 w-[58px] shrink-0 text-right font-mono text-[13px] font-semibold tabular-nums">
                <span className="text-text-primary/40">{zone.team[i]}</span>
                <span className="text-text-primary/15"> / </span>
                <span className={on ? "text-text-primary/90" : "text-text-primary/55"}>
                  {zone.player[i]}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>

      <p className="mt-1 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/20">
        Tick = an even three-way split
      </p>

      <p className="mt-3 border-l-2 border-text-primary/15 pl-3 text-[13px] leading-relaxed text-text-primary/65">
        {channelSentence(zone, playerName)}
      </p>
    </section>
  );
}
