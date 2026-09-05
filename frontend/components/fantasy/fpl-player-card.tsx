import Image from "next/image";
import Link from "next/link";
import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import { FplFixturePill } from "./fpl-fixture-pill";

/**
 * One player on the pitch: photo, name, fixture strip.
 *
 * NO TRANSFER OR REMOVE CONTROLS, deliberately. FPL's own card carries a swap
 * arrow and a cross; ours cannot, because this view is a read-only mirror of a
 * team held on FPL's servers and we have no authenticated write path to it.
 * Rendering controls that cannot act would be a lie about what the page does —
 * worse than the buttons being absent.
 *
 * ONE FONT SIZE DRIVES THE WHOLE CARD. The root sets a `cqw`-based font-size
 * and every dimension inside is in `em`, so the card scales as a single object
 * with the pitch. That matters because the pitch is capped by viewport height
 * on this page, so its width swings between roughly 370px and 560px across
 * screens — a card fixed in px would be cramped at one end and stranded at the
 * other. `cqw` resolves against the PITCH (it declares `@container`), not the
 * viewport, so the card tracks the thing it sits on. The `clamp()` puts a floor
 * and a ceiling on it so text never falls below legibility or grows comic.
 *
 * THE WHOLE CARD IS A LINK where identity resolved. That is the reason FPL was
 * bridged onto canonical players at all: an FPL row that opens our own player
 * page, with its shot map and percentile radar, is something no other FPL site
 * can offer. Where `slug` is null — the academy players Transfermarkt does not
 * carry, and any pick our nightly ingest has not seen — it renders as a plain
 * div. It is never hidden: a squad that silently drops a player the user
 * actually owns is worse than one showing a name without a link.
 */

/** `a` (available) is the only status worth saying nothing about. */
const STATUS_DOT: Record<string, { className: string; label: string }> = {
  d: { className: "bg-result-draw", label: "Doubtful" },
  i: { className: "bg-result-loss", label: "Injured" },
  s: { className: "bg-result-loss", label: "Suspended" },
  u: { className: "bg-text-primary/40", label: "Unavailable" },
};

function armbandFor(player: FplSquadPlayer): { text: string; title: string } | null {
  // multiplier, not is_captain: under Triple Captain it is 3, and when a
  // captain does not play FPL moves the armband to the vice while `is_captain`
  // still points at the original pick. The multiplier is what actually scored.
  if (player.multiplier >= 3) return { text: "3C", title: "Triple Captain" };
  if (player.multiplier === 2) return { text: "C", title: "Captain" };
  if (player.isViceCaptain) return { text: "V", title: "Vice-captain" };
  return null;
}

export function FplPlayerCard({ player }: { player: FplSquadPlayer }) {
  const status = STATUS_DOT[player.status];
  const armband = armbandFor(player);
  const fullName = player.player_name ?? player.web_name;

  const card = (
    <div
      // The one size everything else is derived from.
      className="w-full overflow-hidden rounded-[0.55em] border border-text-primary/[0.07] bg-bg-card/80 text-[clamp(7px,1.9cqw,12.5px)] shadow-sm transition-colors group-hover:border-text-primary/25"
    >
      <div className="relative flex aspect-5/4 w-full items-end justify-center overflow-hidden bg-text-primary/[0.05]">
        {player.photo_url ? (
          <Image
            src={player.photo_url}
            alt=""
            fill
            // The pitch is at most ~560px wide and a card is a fifth of that,
            // so these never need more than ~240px even at 2x.
            sizes="120px"
            className="object-cover object-top"
          />
        ) : (
          // No photo is normal, not an error — render the position instead of
          // an empty grey box so the card still says something.
          <span className="pb-[0.45em] font-mono text-[0.85em] font-bold text-text-primary/25">
            {player.position_short}
          </span>
        )}

        {armband && (
          <span
            title={armband.title}
            aria-label={armband.title}
            className="absolute left-[0.35em] top-[0.35em] z-10 flex h-[1.5em] min-w-[1.5em] items-center justify-center rounded-full bg-text-primary px-[0.3em] font-mono text-[0.75em] font-black leading-none text-bg-primary"
          >
            {armband.text}
          </span>
        )}

        {status && (
          // Colour is not the only signal — the title carries FPL's own news
          // string, which is the actually useful part ("Knock - 75% chance").
          <span
            title={player.news || status.label}
            aria-label={status.label}
            className={`absolute right-[0.35em] top-[0.35em] z-10 h-[0.65em] w-[0.65em] rounded-full ring-1 ring-bg-card ${status.className}`}
          />
        )}
      </div>

      <div className="truncate px-[0.4em] py-[0.45em] text-center font-semibold leading-none text-text-primary/85">
        {player.web_name}
      </div>

      <FplFixturePill fixtures={player.fixtures} />
    </div>
  );

  if (!player.slug) {
    return (
      <div className="group block w-full" title={fullName}>
        {card}
      </div>
    );
  }

  return (
    <Link
      href={`/player/${player.slug}`}
      title={fullName}
      className="group block w-full cursor-pointer rounded-[0.55em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {card}
    </Link>
  );
}
