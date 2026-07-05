"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { savePrediction, type SaveResult } from "@/lib/actions/predictions";
import { ShotMapInput } from "@/components/predict/shot-map-input";
import { FormationInput } from "@/components/predict/formation-input";
import { PassLinksInput } from "@/components/predict/pass-links-input";
import type {
  FlanksPayload,
  FormationPayload,
  MatchLineups,
  PassLinksPayload,
  PossessionPayload,
  PredictionDimension,
  PredictionItem,
  ShotMapPayload,
  ShotsOnTargetPayload,
} from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
  badge: string | null;
}

interface Props {
  matchNo: number;
  home: TeamInfo;
  away: TeamInfo;
  isAuthed: boolean;
  lineupsOpen: boolean;
  players: MatchLineups;
  existingItems: PredictionItem[];
  existingBanker: PredictionDimension | null;
}

type Channels = { left: number; center: number; right: number };

function findPayload<T>(
  items: PredictionItem[],
  dim: PredictionDimension,
): T | undefined {
  return items.find((i) => i.dimension === dim)?.payload as T | undefined;
}

/** Normalise three raw channel values to integer percentages summing to 100. */
function normChannels(z: Channels): Channels {
  const total = z.left + z.center + z.right || 1;
  const left = Math.round((z.left / total) * 100);
  const center = Math.round((z.center / total) * 100);
  return { left, center, right: 100 - left - center };
}

const DIMENSION_LABELS: Record<string, string> = {
  possession: "Possession",
  shots_on_target: "Shots on target",
  flanks: "Attack by flanks",
  shot_map: "Shot map",
  formation: "Formation",
  pass_links: "Pass connections",
};

export function PredictForm({
  matchNo,
  home,
  away,
  isAuthed,
  lineupsOpen,
  players,
  existingItems,
  existingBanker,
}: Props) {
  const router = useRouter();
  const draftKey = `flickstat:predict:${matchNo}`;
  const poss0 = findPayload<PossessionPayload>(existingItems, "possession");
  const sot0 = findPayload<ShotsOnTargetPayload>(existingItems, "shots_on_target");
  const fl0 = findPayload<FlanksPayload>(existingItems, "flanks");
  const sm0 = findPayload<ShotMapPayload>(existingItems, "shot_map");
  const fm0 = findPayload<FormationPayload>(existingItems, "formation");
  const pl0 = findPayload<PassLinksPayload>(existingItems, "pass_links");

  const [possession, setPossession] = useState(poss0?.home ?? 50);
  const [sot, setSot] = useState({
    home: sot0?.home ?? 3,
    away: sot0?.away ?? 3,
  });
  const [flanks, setFlanks] = useState<FlanksPayload>(
    fl0 ?? {
      home: { left: 33, center: 34, right: 33 },
      away: { left: 33, center: 34, right: 33 },
    },
  );
  const [shots, setShots] = useState<ShotMapPayload>(
    sm0 ?? { home: [], away: [] },
  );
  const [formation, setFormation] = useState<FormationPayload>(
    fm0 ?? { home: "4-3-3", away: "4-3-3" },
  );
  const [passLinks, setPassLinks] = useState<PassLinksPayload>(
    pl0 ?? { home: [], away: [] },
  );
  const [banker, setBanker] = useState<PredictionDimension | null>(
    existingBanker,
  );

  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<SaveResult | null>(null);

  // Restore an anonymous draft saved before a login round-trip (only when there
  // is no server entry, which always wins). Client-only to avoid hydration drift.
  useEffect(() => {
    if (existingItems.length > 0) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.possession === "number") setPossession(d.possession);
      if (d.sot) setSot(d.sot);
      if (d.flanks) setFlanks(d.flanks);
      if (d.shots) setShots(d.shots);
      if (d.formation) setFormation(d.formation);
      if (d.passLinks) setPassLinks(d.passLinks);
      if (d.banker !== undefined) setBanker(d.banker);
    } catch {
      /* ignore corrupt draft */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit() {
    setResult(null);

    // Not signed in: stash the draft and send to login; they return here and
    // tap Submit again to lock in. Keeps the flow open to everyone.
    if (!isAuthed) {
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({ possession, sot, flanks, shots, formation, passLinks, banker }),
        );
      } catch {
        /* private mode / storage full — proceed to login anyway */
      }
      router.push(
        `/login?next=${encodeURIComponent(`/worldcup/match/${matchNo}/predict`)}`,
      );
      return;
    }

    const items: { dimension: PredictionDimension; payload: unknown }[] = [
      { dimension: "possession", payload: { home: possession } },
      {
        dimension: "shots_on_target",
        payload: { home: sot.home, away: sot.away },
      },
      {
        dimension: "flanks",
        payload: {
          home: normChannels(flanks.home),
          away: normChannels(flanks.away),
        },
      },
      { dimension: "shot_map", payload: shots },
    ];
    if (lineupsOpen) {
      items.push({ dimension: "formation", payload: formation });
      items.push({ dimension: "pass_links", payload: passLinks });
    }
    startTransition(async () => {
      const res = await savePrediction({ matchNo, banker, items });
      if (res.ok) {
        try {
          localStorage.removeItem(draftKey);
        } catch {
          /* ignore */
        }
      }
      setResult(res);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {/* How it works */}
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 text-[12px] leading-relaxed text-text-primary/55">
        <p className="mb-1 text-[13px] font-semibold text-text-primary/75">How it works</p>
        Predict how the match will play out below — drag the sliders, tap the pitch
        to place shots. It&apos;s all interactive; sign in only when you&apos;re ready to
        lock in. You can edit until kickoff.
        <span className="mt-2 block">
          <span className="font-semibold text-amber-300">★ Banker</span> — tap it on the
          one prediction you&apos;re most confident about. That dimension scores{" "}
          <span className="font-semibold text-text-primary/80">double</span> (one banker per match).
        </span>
      </div>

      {/* Possession */}
      <Section
        title="Possession"
        desc="Your predicted share of the ball between the two teams."
        dim="possession"
        banker={banker}
        setBanker={setBanker}
      >
        <div className="flex items-center justify-between text-[13px] font-mono mb-2">
          <span style={{ color: home.color }}>{possession}%</span>
          <span className="text-text-primary/35">{home.name} vs {away.name}</span>
          <span style={{ color: away.color }}>{100 - possession}%</span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full">
          <div style={{ width: `${possession}%`, background: home.color }} />
          <div style={{ width: `${100 - possession}%`, background: away.color }} />
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={possession}
          onChange={(e) => setPossession(Number(e.target.value))}
          className="mt-3 w-full accent-text-primary"
          aria-label="Home possession percentage"
        />
      </Section>

      {/* Shots on target */}
      <Section
        title="Shots on target"
        desc="How many shots on target each team will register."
        dim="shots_on_target"
        banker={banker}
        setBanker={setBanker}
      >
        <div className="flex items-center justify-around">
          <Stepper
            label={home.name}
            color={home.color}
            value={sot.home}
            onChange={(v) => setSot((s) => ({ ...s, home: v }))}
          />
          <Stepper
            label={away.name}
            color={away.color}
            value={sot.away}
            onChange={(v) => setSot((s) => ({ ...s, away: v }))}
          />
        </div>
      </Section>

      {/* Attack by flanks */}
      <Section
        title="Attack by flanks"
        desc="Share of each team's final-third entries by channel — auto-normalised to 100%."
        dim="flanks"
        banker={banker}
        setBanker={setBanker}
      >
        <div className="flex flex-col gap-5">
          <ChannelGrid
            team={home}
            value={flanks.home}
            onChange={(z) => setFlanks((f) => ({ ...f, home: z }))}
          />
          <ChannelGrid
            team={away}
            value={flanks.away}
            onChange={(z) => setFlanks((f) => ({ ...f, away: z }))}
          />
        </div>
      </Section>

      {/* Shot map */}
      <Section
        title="Shot map"
        desc="Place where you think each team's shots will come from."
        dim="shot_map"
        banker={banker}
        setBanker={setBanker}
      >
        <ShotMapInput value={shots} onChange={setShots} home={home} away={away} />
      </Section>

      {/* Lineup-gated dimensions — open ~1h before kickoff when the XI drops.
          Until then, show a locked teaser so players know more is coming. */}
      {lineupsOpen ? (
        <>
          <Section
            title="Formation"
            desc="The shape you think each team will line up in."
            dim="formation"
            banker={banker}
            setBanker={setBanker}
          >
            <FormationInput
              value={formation}
              onChange={setFormation}
              home={home}
              away={away}
            />
          </Section>

          <Section
            title="Pass connections"
            desc="The strongest passing partnerships you expect (up to 3 per team)."
            dim="pass_links"
            banker={banker}
            setBanker={setBanker}
          >
            <PassLinksInput
              value={passLinks}
              onChange={setPassLinks}
              home={{ name: home.name, color: home.color, players: players.home, formation: players.homeFormation }}
              away={{ name: away.name, color: away.color, players: players.away, formation: players.awayFormation }}
            />
          </Section>
        </>
      ) : (
        <LineupGatedTeaser />
      )}

      {/* Submit */}
      <div className="sticky bottom-3 mt-2">
        <button
          onClick={submit}
          disabled={isPending}
          className="w-full rounded-lg bg-text-primary px-4 py-3 text-[14px] font-semibold text-black transition hover:bg-text-primary/90 disabled:opacity-60"
        >
          {isPending
            ? "Saving…"
            : isAuthed
              ? "Submit prediction"
              : "Sign in to lock in"}
        </button>
        {!isAuthed && !result && (
          <p className="mt-2 text-center text-[12px] text-text-primary/40">
            Play freely — sign in only when you&apos;re ready to lock in and join the leaderboard.
          </p>
        )}
        {result && (
          <p
            className={`mt-2 text-center text-[13px] ${
              result.ok ? "text-green-400" : "text-red-400"
            }`}
          >
            {result.ok
              ? `Locked in${banker ? ` · banker: ${DIMENSION_LABELS[banker] ?? banker}` : ""}. Editable until kickoff.`
              : result.error}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Placeholder shown in place of the two lineup-gated dimensions (Formation,
 * Pass connections) before they unlock. They open ~1h before kickoff once the
 * starting XIs are confirmed — without this, the sections simply don't render
 * and players have no idea more predictions are coming. Mirrors the locked
 * dimensions so it reads as "two more, on the way".
 */
function LineupGatedTeaser() {
  const upcoming = [
    { title: "Formation", desc: "Predict the shape each team lines up in." },
    {
      title: "Pass connections",
      desc: "Pick each team's strongest passing partnerships.",
    },
  ];
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-text-primary/[0.08] bg-text-primary/[0.012] p-4">
      <div className="mb-1 flex items-center gap-2">
        <LockGlyph />
        <p className="text-[13px] font-semibold text-text-primary/75">
          2 more unlock when lineups drop
        </p>
        <span className="ml-auto rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
          ~1h before kickoff
        </span>
      </div>
      <p className="mb-3 text-[12px] leading-relaxed text-text-primary/50">
        Once the starting XIs are confirmed (about an hour before kickoff), two
        more predictions open up here. Lock in the ones below now — you can come
        back to add these, and keep editing everything until kickoff.
      </p>
      <div className="flex flex-col gap-2">
        {upcoming.map((u) => (
          <div
            key={u.title}
            className="flex items-center gap-3 rounded-lg border border-text-primary/[0.04] bg-text-primary/[0.015] px-3 py-2.5"
          >
            <LockGlyph muted />
            <div>
              <p className="text-[13px] font-medium text-text-primary/70">{u.title}</p>
              <p className="text-[12px] text-text-primary/40">{u.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LockGlyph({ muted = false }: { muted?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 shrink-0 ${muted ? "text-text-primary/30" : "text-amber-300/80"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function Section({
  title,
  desc,
  dim,
  banker,
  setBanker,
  children,
}: {
  title: string;
  desc?: string;
  dim: PredictionDimension;
  banker: PredictionDimension | null;
  setBanker: (d: PredictionDimension | null) => void;
  children: React.ReactNode;
}) {
  const isBanker = banker === dim;
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
          {title}
        </p>
        <button
          onClick={() => setBanker(isBanker ? null : dim)}
          title="Score this prediction double — pick the one you're most confident about (one per match)."
          className={`font-mono text-[10px] font-bold uppercase tracking-wider rounded border px-2 py-0.5 transition ${
            isBanker
              ? "border-amber-400/60 text-amber-300 bg-amber-400/10"
              : "border-text-primary/10 text-text-primary/40 hover:text-text-primary/70 hover:border-text-primary/25"
          }`}
          aria-pressed={isBanker}
        >
          ★ Banker
        </button>
      </div>
      {desc && <p className="mb-3 text-[11px] text-text-primary/45">{desc}</p>}
      {children}
    </div>
  );
}

function Stepper({
  label,
  color,
  value,
  onChange,
}: {
  label: string;
  color: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-[12px] font-semibold" style={{ color }}>
        {label}
      </span>
      <div className="flex items-center gap-3">
        <button
          onClick={() => onChange(Math.max(0, value - 1))}
          className="h-8 w-8 rounded-full border border-text-primary/15 text-text-primary/70 hover:bg-text-primary/[0.06]"
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <span className="w-8 text-center font-mono text-[20px] font-bold text-text-primary">
          {value}
        </span>
        <button
          onClick={() => onChange(Math.min(30, value + 1))}
          className="h-8 w-8 rounded-full border border-text-primary/15 text-text-primary/70 hover:bg-text-primary/[0.06]"
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

/**
 * Attack-by-flanks input. Mirrors the EPL "Attack By Flanks" viz
 * (components/match/flank-attack.tsx): a pitch split into Left / Center / Right
 * channels, each a bar whose fill height is that channel's predicted share of
 * final-third entries. − / + nudge a channel and the three auto-normalise to
 * 100% (normChannels), so the bars visibly rise and fall — far clearer than
 * three abstract sliders.
 */
function ChannelGrid({
  team,
  value,
  onChange,
}: {
  team: TeamInfo;
  value: Channels;
  onChange: (z: Channels) => void;
}) {
  const pct = normChannels(value);
  const keys: (keyof Channels)[] = ["left", "center", "right"];
  const labels = { left: "Left", center: "Center", right: "Right" };
  const bump = (k: keyof Channels, d: number) =>
    onChange({ ...value, [k]: Math.max(0, Math.min(100, value[k] + d)) });

  return (
    <div>
      <p className="mb-2 text-center text-[13px] font-semibold" style={{ color: team.color }}>
        {team.name}
      </p>

      {/* Pitch — three channels, bar height = share of final-third entries */}
      <div className="flex h-32 gap-1.5 rounded-[10px] border border-text-primary/[0.05] bg-text-primary/[0.015] p-1.5">
        {keys.map((k) => (
          <div
            key={k}
            className="relative flex-1 overflow-hidden rounded-md border border-text-primary/[0.04] bg-text-primary/[0.02]"
          >
            <div
              className="absolute inset-x-0 bottom-0 transition-[height] duration-150"
              style={{
                height: `${pct[k]}%`,
                background: `linear-gradient(to top, ${team.color}, ${team.color}55)`,
              }}
            />
            <span className="absolute inset-x-0 top-1.5 text-center font-mono text-[14px] font-bold text-text-primary">
              {pct[k]}%
            </span>
            <span className="absolute inset-x-0 bottom-1 text-center font-mono text-[9px] font-bold uppercase tracking-wider text-text-primary/45">
              {labels[k]}
            </span>
          </div>
        ))}
      </div>

      {/* Per-channel − / + */}
      <div className="mt-2 flex gap-1.5">
        {keys.map((k) => (
          <div key={k} className="flex flex-1 items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => bump(k, -5)}
              className="h-7 w-7 rounded-full border border-text-primary/15 text-text-primary/70 transition hover:bg-text-primary/[0.06]"
              aria-label={`Decrease ${team.name} ${labels[k]} attack`}
            >
              −
            </button>
            <button
              type="button"
              onClick={() => bump(k, 5)}
              className="h-7 w-7 rounded-full border border-text-primary/15 text-text-primary/70 transition hover:bg-text-primary/[0.06]"
              aria-label={`Increase ${team.name} ${labels[k]} attack`}
            >
              +
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
