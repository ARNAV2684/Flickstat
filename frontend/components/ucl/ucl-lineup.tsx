import Image from "next/image";
import Link from "next/link";
import type { UclLineupEntry, UclTeam } from "@/types/ucl";

/**
 * UCL lineup — formation diagram + bench. Trusts BSD's tactical
 * array order (lineup_index) for the back-to-front sequence: GK
 * first, then defenders, midfielders, attackers. Distributes the
 * outfield 10 into formation layers (e.g. 4-3-3 → buckets of 4/3/3),
 * then renders top-to-bottom so attackers sit highest on the pitch.
 *
 * Player avatars use cutout_url (transparent PNG); name links to
 * the canonical PL profile when lens_player_id is non-null.
 */

interface Props {
  lineups: UclLineupEntry[];
  homeTeam: UclTeam;
  awayTeam: UclTeam;
}

function parseFormation(formation: string | null): number[] {
  if (!formation) return [4, 4, 2];
  const parts = formation.split("-").map((s) => parseInt(s, 10)).filter((n) => !isNaN(n));
  return parts.length ? parts : [4, 4, 2];
}

function surname(name: string | null): string {
  if (!name) return "";
  const parts = name.split(" ");
  return parts[parts.length - 1];
}

function PlayerChip({ p }: { p: UclLineupEntry }) {
  const label = surname(p.name);
  const initials = label.slice(0, 2).toUpperCase();
  // Prefer transparent cutout when available (Bayern/PSG/Atléti via
  // BSD enrichment). Fall back to photo_url for Arsenal — the
  // canonical PL pipeline stored thumbs only, not cutouts, for those
  // players. Final fallback: muted initials placeholder.
  const imgSrc = p.cutout_url ?? p.photo_url;
  return (
    <div className="flex flex-col items-center gap-1 px-1">
      <div className="relative">
        {imgSrc ? (
          <Image
            src={imgSrc}
            alt={p.name ?? ""}
            width={56} height={56}
            className="size-14 rounded-full bg-black/30 object-cover ring-2 ring-text-primary/30"
            unoptimized
          />
        ) : (
          <div className="flex size-14 items-center justify-center rounded-full bg-text-primary/10 text-xs font-semibold text-text-primary/70 ring-2 ring-text-primary/20">
            {initials}
          </div>
        )}
        {p.jersey_number && (
          <span className="absolute -bottom-1 -right-1 rounded-full bg-black/85 px-1.5 py-0.5 text-[9px] font-semibold text-text-primary ring-1 ring-text-primary/30">{p.jersey_number}</span>
        )}
      </div>
      <NameLabel p={p} />
      {(p.rating != null || (p.goals ?? 0) > 0 || p.yellow_card || p.red_card) && (
        <div className="flex items-center gap-1 text-[10px]">
          {(p.goals ?? 0) > 0 && <span aria-label={`${p.goals} goals`}>{"⚽".repeat(Math.min(p.goals!, 3))}</span>}
          {p.yellow_card && <span className="inline-block h-2.5 w-2 rounded-sm bg-amber-400" aria-label="yellow" />}
          {p.red_card && <span className="inline-block h-2.5 w-2 rounded-sm bg-red-500" aria-label="red" />}
          {p.rating != null && (
            <span className="rounded bg-emerald-500/90 px-1 font-mono tabular-nums text-black">{p.rating.toFixed(1)}</span>
          )}
        </div>
      )}
    </div>
  );
}

function NameLabel({ p }: { p: UclLineupEntry }) {
  const label = surname(p.name);
  if (p.lens_player_id) {
    return <Link href={`/player/${p.lens_player_id}`} className="text-xs font-medium text-text-primary hover:underline">{label}</Link>;
  }
  return <span className="text-xs font-medium text-text-primary">{label}</span>;
}

function FormationGrid({ players, formation }: { players: UclLineupEntry[]; formation: string | null }) {
  // players come pre-sorted by lineup_index from the RPC (BSD's
  // tactical order: GK, then back-to-front).
  const gk = players.filter((p) => p.position === "G");
  const outfield = players.filter((p) => p.position !== "G");
  const layers = parseFormation(formation);

  const buckets: UclLineupEntry[][] = layers.map(() => []);
  let cur = 0;
  for (let i = 0; i < layers.length; i++) {
    for (let j = 0; j < layers[i] && cur < outfield.length; j++) {
      buckets[i].push(outfield[cur++]);
    }
  }
  while (cur < outfield.length) buckets[buckets.length - 1].push(outfield[cur++]);

  return (
    <div className="flex h-[420px] flex-col justify-between py-3">
      {[...buckets].reverse().map((row, idx) => (
        <div key={idx} className="flex justify-around">
          {[...row].reverse().map((p) => <PlayerChip key={p.bsd_player_id} p={p} />)}
        </div>
      ))}
      <div className="flex justify-center">
        {gk.map((p) => <PlayerChip key={p.bsd_player_id} p={p} />)}
      </div>
    </div>
  );
}

function BenchList({ subs }: { subs: UclLineupEntry[] }) {
  if (subs.length === 0) return <div className="px-4 py-3 text-xs text-text-primary/40">No subs listed.</div>;
  return (
    <ul className="divide-y divide-text-primary/5">
      {subs.map((p) => (
        <li key={p.bsd_player_id} className="flex items-center justify-between px-4 py-2 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 text-right font-mono text-[11px] tabular-nums text-text-primary/35">{p.jersey_number ?? ""}</span>
            {p.lens_player_id ? (
              <Link href={`/player/${p.lens_player_id}`} className="truncate text-text-primary/85 hover:underline">{p.name}</Link>
            ) : (
              <span className="truncate text-text-primary/85">{p.name}</span>
            )}
          </div>
          {p.sub_in != null && <span className="font-mono text-[10px] tabular-nums text-emerald-300">↑ {p.sub_in}&apos;</span>}
        </li>
      ))}
    </ul>
  );
}

function TeamColumn({ team, starters, subs }: { team: UclTeam; starters: UclLineupEntry[]; subs: UclLineupEntry[] }) {
  const formation = starters[0]?.formation ?? null;
  const bgColor = team.colour_primary ?? "#1e1b4b";
  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 text-text-primary" style={{ backgroundColor: `${bgColor}` }}>
        <div className="flex items-center gap-2 min-w-0">
          {team.badge_url && <Image src={team.badge_url} alt={team.name} width={20} height={20} unoptimized />}
          <span className="truncate font-semibold">{team.short_name ?? team.name}</span>
        </div>
        {formation && <span className="font-mono text-xs tracking-wider text-text-primary/85">{formation}</span>}
      </div>
      <div className="bg-gradient-to-b from-emerald-700/40 via-emerald-700/30 to-emerald-800/40">
        <FormationGrid players={starters} formation={formation} />
      </div>
      <div className="border-t border-text-primary/10">
        <div className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-text-primary/45">Bench</div>
        <BenchList subs={subs} />
      </div>
    </div>
  );
}

export function UclLineup({ lineups, homeTeam, awayTeam }: Props) {
  const homeStarters = lineups.filter((l) => l.is_home && l.is_starter);
  const homeSubs     = lineups.filter((l) => l.is_home && !l.is_starter);
  const awayStarters = lineups.filter((l) => !l.is_home && l.is_starter);
  const awaySubs     = lineups.filter((l) => !l.is_home && !l.is_starter);

  if (homeStarters.length === 0 && awayStarters.length === 0) {
    return (
      <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 p-6 text-center text-sm text-text-primary/50">
        Lineups not yet announced.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <TeamColumn team={homeTeam} starters={homeStarters} subs={homeSubs} />
      <TeamColumn team={awayTeam} starters={awayStarters} subs={awaySubs} />
    </div>
  );
}
