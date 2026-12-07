import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { meanDifficulty, ratio } from "@/lib/utils/fpl-stats";

/**
 * The facts worth reading before the numbers.
 *
 * EVERY CHIP IS A FACT AND NONE IS A VERDICT. `/fantasy`'s own copy commits to
 * "suggestions, not predictions", so there is no SELL badge, no traffic light
 * and no score out of ten in here. "Knock - 75% chance of playing" and "price
 * fell £0.1m this gameweek" are things that happened; what they are worth is
 * the manager's call, and they are the ones holding him.
 *
 * THE FLAG CHIP IS THE HIGHEST-VALUE ROW ON THE WHOLE PANEL, and it is first
 * for that reason. FPL's `news` string is the only genuinely actionable prose
 * the game publishes, and the pitch card can afford a coloured dot and a
 * tooltip — invisible on touch, unreachable by keyboard, unscannable across
 * fifteen players. `fpl-squad-notes.tsx` was built to surface it in a column
 * of its own and is now permanently commented out of the page, so THIS IS THE
 * ONLY PLACE THAT TEXT IS READABLE. Do not drop it to save vertical space.
 *
 * `FLAG_TONE` IS COPIED FROM THAT FILE RATHER THAN IMPORTED. It is dormant
 * code kept for reference and nothing live should depend on it — an import
 * would make deleting it a breaking change, which is the opposite of what
 * "dormant" means. The five statuses are FPL's own and have not changed.
 *
 * NOTHING RENDERS WHEN THERE IS NOTHING TO SAY. A strip that always appears —
 * with a cheerful "all clear" for a fit player on a kind run — is a strip that
 * teaches the reader to skip the space it occupies, and then the flag chip is
 * invisible on the week it matters.
 */

/** `a` = available. Anything else is worth surfacing. FPL's own codes. */
const FLAG_TONE: Record<string, { label: string; dot: string }> = {
  d: { label: "Doubtful", dot: "bg-result-draw" },
  i: { label: "Injured", dot: "bg-result-loss" },
  s: { label: "Suspended", dot: "bg-result-loss" },
  u: { label: "Unavailable", dot: "bg-text-primary/40" },
  n: { label: "Not in squad", dot: "bg-text-primary/40" },
};

/** A kind run at or below this mean difficulty. FPL's scale is 1–5. */
const KIND_RUN = 2.5;
/** A hard run at or above this. */
const HARD_RUN = 4;
/** Below this many average minutes per start, he is coming off early. */
const SUBBED_OFF_MINUTES = 70;
/** Too few starts to call it a pattern. */
const MIN_STARTS_FOR_PATTERN = 3;

function Chip({
  children,
  dot,
  tone = "neutral",
  pill = false,
}: {
  children: React.ReactNode;
  /** A status colour, for the flag chip only. */
  dot?: string;
  tone?: "neutral" | "good" | "bad";
  /** The desktop rail's rounded inline chip — see `FplDossierSignals`. */
  pill?: boolean;
}) {
  const border =
    tone === "bad"
      ? "border-result-loss/25"
      : tone === "good"
        ? "border-result-win/25"
        : "border-text-primary/[0.08]";

  return (
    <li
      className={
        pill
          ? `flex items-start gap-1.5 rounded-[16px] border ${border} bg-text-primary/[0.05] px-3 py-1.5 text-[13px] leading-snug text-text-primary/85`
          : `flex items-start gap-1.5 rounded-[8px] border ${border} bg-text-primary/[0.02] px-2 py-1.5 text-[12px] leading-snug text-text-primary/70`
      }
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`mt-[5px] size-2 shrink-0 rounded-full ${dot}`}
        />
      )}
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** "next five", not "next (5)": the rail says it as a sentence. */
const COUNT_WORD = ["", "one", "two", "three", "four", "five", "six"];

/**
 * `list` (the default) is the phone sheet's stacked strip. `pills` is the
 * desktop rail's: rounded chips that wrap inline under the name, and the run
 * said as its average rather than its opponents — the rail draws the next five
 * as chips directly below, so listing them here too would say it twice.
 */
export function FplDossierSignals({
  dossier,
  variant = "list",
}: {
  dossier: FplPlayerDossier;
  variant?: "list" | "pills";
}) {
  const { row } = dossier;
  const chips: React.ReactNode[] = [];
  const pill = variant === "pills";

  // ── 1. Flagged, with the full news string ──
  if (row.status !== "a") {
    const tone = FLAG_TONE[row.status];
    chips.push(
      <Chip key="flag" dot={tone?.dot ?? "bg-text-primary/40"} tone="bad" pill={pill}>
        {/* The word, never the dot alone — colour is not allowed to be the
            only carrier of meaning anywhere in this area. */}
        <span className="font-semibold text-text-primary/85">
          {tone?.label ?? row.status}
        </span>
        {row.news && <span className="text-text-primary/55"> · {row.news}</span>}
        {!row.news && row.chance_next != null && (
          <span className="text-text-primary/55">
            {" "}
            · {row.chance_next}% chance of playing
          </span>
        )}
      </Chip>,
    );
  }

  // ── 2. Price moved this gameweek ──
  if (row.cost_change_event != null && row.cost_change_event !== 0) {
    const rose = row.cost_change_event > 0;
    chips.push(
      <Chip key="price" tone={rose ? "good" : "bad"} pill={pill}>
        Price {pill ? (rose ? "up" : "down") : rose ? "rose" : "fell"}{" "}
        <span className="font-semibold text-text-primary/85">
          £{Math.abs(row.cost_change_event).toFixed(1)}m
        </span>{" "}
        this gameweek
      </Chip>,
    );
  }

  // ── 3. Coming off early ──
  // NOT "often a substitute", which is what the plan asked for and what we
  // cannot know: the hoisted columns carry `minutes` and `starts` and no
  // appearance count, so there is no way to tell a bench cameo from a start.
  // Average minutes per START is computable and answers the useful half of it.
  const minsPerStart = ratio(row.minutes, row.starts);
  if (
    minsPerStart != null &&
    row.starts >= MIN_STARTS_FOR_PATTERN &&
    minsPerStart < SUBBED_OFF_MINUTES
  ) {
    chips.push(
      <Chip key="minutes" pill={pill}>
        Averages{" "}
        <span className="font-semibold text-text-primary/85">
          {minsPerStart.toFixed(0)} minutes
        </span>{" "}
        in the matches he starts
      </Chip>,
    );
  }

  // ── 4. The fixture run, in both directions ──
  // SYMMETRIC ON PURPOSE. The plan listed only the hard-run warning, but a
  // strip that only ever warns is a strip that only appears for bad news —
  // which quietly biases every reading of it towards selling. The same fact in
  // the other direction is one line and keeps the panel neutral.
  const difficulty = meanDifficulty(row.fixtures);
  if (difficulty != null) {
    const opponents = row.fixtures
      .map((f) => f.opponentShort)
      .filter((o): o is string => o != null)
      .join(", ");

    const n = row.fixtures.length;
    const kind = difficulty <= KIND_RUN;
    if (pill && (kind || difficulty >= HARD_RUN)) {
      chips.push(
        <Chip key="run" tone={kind ? "good" : "bad"} pill>
          {kind ? "Kind" : "Hard"} run: next {COUNT_WORD[n] ?? n} average{" "}
          <span className="font-semibold text-text-primary">
            {difficulty.toFixed(1)}
          </span>
        </Chip>,
      );
    } else if (difficulty >= HARD_RUN) {
      chips.push(
        <Chip key="run" tone="bad">
          Hard run next{row.fixtures.length > 1 ? ` (${row.fixtures.length})` : ""}
          {opponents && <span className="text-text-primary/55"> · {opponents}</span>}
        </Chip>,
      );
    } else if (difficulty <= KIND_RUN) {
      chips.push(
        <Chip key="run" tone="good">
          Kind run next{row.fixtures.length > 1 ? ` (${row.fixtures.length})` : ""}
          {opponents && <span className="text-text-primary/55"> · {opponents}</span>}
        </Chip>,
      );
    }
  }

  if (chips.length === 0) return null;

  return (
    <ul
      aria-label="Things worth knowing"
      className={
        pill
          ? "m-0 flex list-none flex-wrap gap-2 p-0"
          : "flex flex-col gap-1.5 px-4 pb-3 pt-3"
      }
    >
      {chips}
    </ul>
  );
}
