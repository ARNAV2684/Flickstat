import Image from "next/image";
import Link from "next/link";
import type { UclLineupEntry, UclTeam } from "@/types/ucl";

/**
 * UCL lineup component — formation diagram for the starting XI plus
 * a bench/subs list, both teams side-by-side. BSD only gives us
 * coarse position codes (G/D/M/F) and the formation string e.g.
 * "4-3-3", so we lay players out by parsing the formation rather
 * than per-player coordinates. Player avatars use the cutout_url
 * (transparent PNG) — pre-resolved by the RPC: canonical PL photo
 * for Arsenal, BSD-side TheSportsDB enrichment for Bayern/PSG/Atléti.
 *
 * Names link to the canonical PL profile when lens_player_id is
 * non-null (Arsenal players); otherwise render as muted text.
 */

interface Props {
  lineups: UclLineupEntry[];
  homeTeam: UclTeam;
  awayTeam: UclTeam;
}

/** Parse a formation string into a list of layer sizes from defence forward. */
function parseFormation(formation: string | null): number[] {
  if (!formation) return [4, 4, 2];
  const parts = formation.split("-").map((s) => parseInt(s, 10)).filter((n) => !isNaN(n));
  if (parts.length === 0) return [4, 4, 2];
  return parts;
}

/** Surname helper for compact name labels on the pitch. */
function surname(name: string | null): string {
  if (!name) return "";
  const parts = name.split(" ");
  return parts[parts.length - 1];
}

function PlayerChip({ p }: { p: UclLineupEntry }) {
  const label = surname(p.name);
  const initials = label.slice(0, 2);
  return (
    <div className="flex flex-col items-center gap-1 px-1">
      <div className="relative">
        {p.cutout_url ? (
          <Image
            src={p.cutout_url}
            alt={p.name ?? ""}
            width={56}
            height={56}
            className="size-14 rounded-full bg-white/10 object-cover ring-2 ring-white/30"
            unoptimized
          />
        ) : (
          <div
            className="flex size-14 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white/70 ring-2 ring-white/30"
            aria-hidden
          >
            {initials.toUpperCase()}
          </div>
        )}
        {p.jersey_number && (
          <span className="absolute -bottom-1 -right-1 rounded-full bg-black/80 px-1.5 py-0.5 text-[9px] font-semibold text-white ring-1 ring-white/40">
            {p.jersey_number}
          </span>
        )}
      </div>
      <NameLabel p={p} />
      {(p.rating != null || (p.goals ?? 0) > 0 || p.yellow_card || p.red_card) && (
        <div className="flex items-center gap-1 text-[10px]">
          {(p.goals ?? 0) > 0 && <span aria-label={`${p.goals} goals`}>{"⚽".repeat(Math.min(p.goals!, 3))}</span>}
          {p.yellow_card && <span className="inline-block h-2.5 w-2 rounded-sm bg-amber-400" aria-label="yellow" />}
          {p.red_card && <span className="inline-block h-2.5 w-2 rounded-sm bg-red-600" aria-label="red" />}
          {p.rating != null && (
            <span className="rounded bg-emerald-700/80 px-1 font-mono tabular-nums text-white">
              {p.rating.toFixed(1)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function NameLabel({ p }: { p: UclLineupEntry }) {
  const label = surname(p.name);
  if (p.lens_player_id) {
    return (
      <Link
        href={`/player/${p.lens_player_id}`}
        className="text-xs font-medium text-white hover:underline"
      >
        {label}
      </Link>
    );
  }
  return <span className="text-xs font-medium text-white/90">{label}</span>;
}

function FormationGrid({ players, formation }: { players: UclLineupEntry[]; formation: string | null }) {
  const layers = parseFormation(formation);
  const gk = players.filter((p) => p.position === "G");
  const outfield = players.filter((p) => p.position !== "G");

  // Distribute outfield players into layer-sized buckets, filling from the
  // back. If formation parsing under-counts (e.g. unusual shape), trailing
  // players land in the last layer. This is approximate by design — BSD
  // doesn't give per-player coordinates so we can't be exact.
  const buckets: UclLineupEntry[][] = layers.map(() => []);
  let cursor = 0;
  for (let i = 0; i < layers.length; i++) {
    const want = layers[i];
    for (let j = 0; j < want && cursor < outfield.length; j++) {
      buckets[i].push(outfield[cursor++]);
    }
  }
  while (cursor < outfield.length) {
    buckets[buckets.length - 1].push(outfield[cursor++]);
  }

  // Render bottom-to-top so attackers visually sit at the top of the pitch.
  const layersTopToBottom = [...buckets].reverse();
  return (
    <div className="space-y-3 py-3">
      {layersTopToBottom.map((row, idx) => (
        <div key={idx} className="flex justify-around">
          {row.map((p) => (
            <PlayerChip key={p.bsd_player_id} p={p} />
          ))}
        </div>
      ))}
      <div className="flex justify-center">
        {gk.map((p) => (
          <PlayerChip key={p.bsd_player_id} p={p} />
        ))}
      </div>
    </div>
  );
}

function BenchList({ subs }: { subs: UclLineupEntry[] }) {
  if (subs.length === 0) {
    return <div className="px-4 py-3 text-xs text-neutral-400">No subs listed.</div>;
  }
  return (
    <ul className="divide-y divide-neutral-100">
      {subs.map((p) => (
        <li key={p.bsd_player_id} className="flex items-center justify-between px-4 py-2 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 text-right font-mono text-xs tabular-nums text-neutral-400">
              {p.jersey_number ?? ""}
            </span>
            {p.lens_player_id ? (
              <Link href={`/player/${p.lens_player_id}`} className="truncate hover:underline">
                {p.name}
              </Link>
            ) : (
              <span className="truncate text-neutral-700">{p.name}</span>
            )}
          </div>
          {p.sub_in != null && (
            <span className="font-mono text-[10px] tabular-nums text-emerald-700">
              ↑ {p.sub_in}&apos;
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function TeamColumn({
  team,
  starters,
  subs,
  bgColor,
}: {
  team: UclTeam;
  starters: UclLineupEntry[];
  subs: UclLineupEntry[];
  bgColor: string;
}) {
  const formation = starters[0]?.formation ?? null;
  return (
    <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
      <div
        className="flex items-center justify-between px-4 py-2.5 text-white"
        style={{ backgroundColor: bgColor }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {team.badge_url && (
            <Image src={team.badge_url} alt={team.name} width={20} height={20} unoptimized />
          )}
          <span className="truncate font-semibold">{team.short_name ?? team.name}</span>
        </div>
        {formation && <span className="font-mono text-xs tracking-wider">{formation}</span>}
      </div>

      {/* Pitch area uses a green gradient backdrop. */}
      <div className="bg-gradient-to-b from-emerald-700/95 via-emerald-700 to-emerald-800">
        <FormationGrid players={starters} formation={formation} />
      </div>

      <div className="border-t border-neutral-200">
        <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Bench
        </div>
        <BenchList subs={subs} />
      </div>
    </div>
  );
}

export function UclLineup({ lineups, homeTeam, awayTeam }: Props) {
  const homeStarters = lineups.filter((l) => l.is_home  && l.is_starter);
  const homeSubs     = lineups.filter((l) => l.is_home  && !l.is_starter);
  const awayStarters = lineups.filter((l) => !l.is_home && l.is_starter);
  const awaySubs     = lineups.filter((l) => !l.is_home && !l.is_starter);

  if (homeStarters.length === 0 && awayStarters.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
        Lineups not yet announced.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <TeamColumn
        team={homeTeam}
        starters={homeStarters}
        subs={homeSubs}
        bgColor={homeTeam.colour_primary ?? "#1e1b4b"}
      />
      <TeamColumn
        team={awayTeam}
        starters={awayStarters}
        subs={awaySubs}
        bgColor={awayTeam.colour_primary ?? "#1e1b4b"}
      />
    </div>
  );
}
