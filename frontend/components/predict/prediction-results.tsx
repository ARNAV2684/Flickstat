import type {
  FlanksPayload,
  FormationPayload,
  PassLinksPayload,
  PossessionPayload,
  PredictionDimension,
  PredictionItem,
  ShotDotPrediction,
  ShotMapPayload,
  ShotsOnTargetPayload,
} from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
}

interface Props {
  home: TeamInfo;
  away: TeamInfo;
  totalScore: number | null;
  banker: PredictionDimension | null;
  items: PredictionItem[];
  actuals: Partial<Record<PredictionDimension, unknown>>;
}

const DIM_TITLES: Record<string, string> = {
  possession: "Possession",
  shots_on_target: "Shots on target",
  flanks: "Attack by flanks",
  shot_map: "Shot map",
  formation: "Formation",
  pass_links: "Pass connections",
};

export function PredictionResults({
  home,
  away,
  totalScore,
  banker,
  items,
  actuals,
}: Props) {
  const scored = items.filter((i) => i.score != null);
  const accuracy =
    scored.length > 0
      ? scored.reduce((s, i) => s + (i.score ?? 0), 0) / scored.length
      : null;

  const order: PredictionDimension[] = [
    "possession",
    "shots_on_target",
    "flanks",
    "shot_map",
    "formation",
    "pass_links",
  ];
  const ordered = order
    .map((dim) => items.find((i) => i.dimension === dim))
    .filter((i): i is PredictionItem => !!i && actuals[i.dimension] != null);

  return (
    <div className="flex flex-col gap-4">
      {/* Summary */}
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
          Your prediction vs what happened
        </p>
        <div className="mt-3 flex items-end gap-6">
          <div>
            <div className="font-mono text-[28px] font-extrabold leading-none text-text-primary">
              {totalScore == null ? "—" : Math.round(totalScore)}
            </div>
            <div className="mt-1 text-[11px] uppercase tracking-wide text-text-primary/40">
              Points
            </div>
          </div>
          <div>
            <div className="font-mono text-[28px] font-extrabold leading-none text-text-primary">
              {accuracy == null ? "—" : `${Math.round(accuracy)}%`}
            </div>
            <div className="mt-1 text-[11px] uppercase tracking-wide text-text-primary/40">
              Accuracy
            </div>
          </div>
        </div>
      </div>

      {ordered.map((item) => (
        <DimensionResult
          key={item.dimension}
          item={item}
          actual={actuals[item.dimension]}
          isBanker={banker === item.dimension}
          home={home}
          away={away}
        />
      ))}
    </div>
  );
}

function DimensionResult({
  item,
  actual,
  isBanker,
  home,
  away,
}: {
  item: PredictionItem;
  actual: unknown;
  isBanker: boolean;
  home: TeamInfo;
  away: TeamInfo;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
          {DIM_TITLES[item.dimension] ?? item.dimension}
          {isBanker && (
            <span className="ml-2 text-amber-300">★ banker ×2</span>
          )}
        </p>
        <span className="font-mono text-[13px] font-bold text-text-primary">
          {item.score == null ? "—" : `${Math.round(item.score)}/100`}
        </span>
      </div>
      <Body item={item} actual={actual} home={home} away={away} />
    </div>
  );
}

function Body({
  item,
  actual,
  home,
  away,
}: {
  item: PredictionItem;
  actual: unknown;
  home: TeamInfo;
  away: TeamInfo;
}) {
  switch (item.dimension) {
    case "possession": {
      const p = item.payload as PossessionPayload;
      const a = actual as PossessionPayload;
      return (
        <div className="flex flex-col gap-2">
          <SplitBar label="You" home={p.home} hC={home.color} aC={away.color} />
          <SplitBar label="Actual" home={a.home} hC={home.color} aC={away.color} />
        </div>
      );
    }
    case "shots_on_target": {
      const p = item.payload as ShotsOnTargetPayload;
      const a = actual as ShotsOnTargetPayload;
      return (
        <div className="grid grid-cols-2 gap-3 text-center">
          <NumPair label={home.name} you={p.home} actual={a.home} color={home.color} />
          <NumPair label={away.name} you={p.away} actual={a.away} color={away.color} />
        </div>
      );
    }
    case "flanks": {
      const p = item.payload as FlanksPayload;
      const a = actual as FlanksPayload;
      return (
        <div className="grid grid-cols-2 gap-4">
          <ChannelCompare team={home} pred={p.home} actual={a.home} />
          <ChannelCompare team={away} pred={p.away} actual={a.away} />
        </div>
      );
    }
    case "shot_map": {
      const p = item.payload as ShotMapPayload;
      const a = actual as ShotMapPayload;
      return (
        <div className="grid grid-cols-2 gap-3">
          <MiniPitch title="You" home={p.home} away={a ? p.away : []} hC={home.color} aC={away.color} />
          <MiniPitch title="Actual" home={a.home} away={a.away} hC={home.color} aC={away.color} />
        </div>
      );
    }
    case "formation": {
      const p = item.payload as FormationPayload;
      const a = actual as FormationPayload;
      return (
        <div className="grid grid-cols-2 gap-3 text-center">
          <TextPair label={home.name} you={p.home} actual={a.home} color={home.color} />
          <TextPair label={away.name} you={p.away} actual={a.away} color={away.color} />
        </div>
      );
    }
    case "pass_links": {
      const p = item.payload as PassLinksPayload;
      const a = actual as PassLinksPayload;
      return (
        <div className="grid grid-cols-2 gap-4">
          <PairsCompare team={home} pred={p.home} actual={a.home} />
          <PairsCompare team={away} pred={p.away} actual={a.away} />
        </div>
      );
    }
    default:
      return null;
  }
}

function TextPair({
  label,
  you,
  actual,
  color,
}: {
  label: string;
  you: string;
  actual: string;
  color: string;
}) {
  return (
    <div className="rounded-lg border border-text-primary/[0.05] p-2">
      <div className="text-[11px] font-semibold" style={{ color }}>
        {label}
      </div>
      <div className="mt-1 font-mono text-[13px] text-text-primary/80">
        You {you || "—"} · Actual {actual || "—"}
      </div>
    </div>
  );
}

function PairsCompare({
  team,
  pred,
  actual,
}: {
  team: TeamInfo;
  pred: [string, string][];
  actual: [string, string][];
}) {
  const fmt = (p: [string, string]) => `${p[0]} ↔ ${p[1]}`;
  const actualKeys = new Set(
    actual.map((p) => [p[0], p[1]].map((s) => s.trim().toLowerCase()).sort().join("|")),
  );
  const hit = (p: [string, string]) =>
    actualKeys.has([p[0], p[1]].map((s) => s.trim().toLowerCase()).sort().join("|"));
  return (
    <div>
      <p className="mb-2 text-center text-[12px] font-semibold" style={{ color: team.color }}>
        {team.name}
      </p>
      <p className="mb-1 text-[10px] uppercase tracking-wide text-text-primary/35">You</p>
      <div className="mb-2 flex flex-col gap-1">
        {pred.length === 0 ? (
          <span className="text-[12px] text-text-primary/40">—</span>
        ) : (
          pred.map((p, i) => (
            <span
              key={i}
              className={`text-[12px] ${hit(p) ? "text-green-400" : "text-text-primary/55"}`}
            >
              {hit(p) ? "✓ " : ""}
              {fmt(p)}
            </span>
          ))
        )}
      </div>
      <p className="mb-1 text-[10px] uppercase tracking-wide text-text-primary/35">Actual top</p>
      <div className="flex flex-col gap-1">
        {actual.length === 0 ? (
          <span className="text-[12px] text-text-primary/40">—</span>
        ) : (
          actual.map((p, i) => (
            <span key={i} className="text-[12px] text-text-primary/70">
              {fmt(p)}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

function SplitBar({
  label,
  home,
  hC,
  aC,
}: {
  label: string;
  home: number;
  hC: string;
  aC: string;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] text-text-primary/50">
        <span>{label}</span>
        <span className="font-mono">
          {home}% · {100 - home}%
        </span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full">
        <div style={{ width: `${home}%`, background: hC }} />
        <div style={{ width: `${100 - home}%`, background: aC }} />
      </div>
    </div>
  );
}

function NumPair({
  label,
  you,
  actual,
  color,
}: {
  label: string;
  you: number;
  actual: number;
  color: string;
}) {
  return (
    <div className="rounded-lg border border-text-primary/[0.05] p-2">
      <div className="text-[11px] font-semibold" style={{ color }}>
        {label}
      </div>
      <div className="mt-1 font-mono text-[13px] text-text-primary/80">
        You {you} · Actual {actual}
      </div>
    </div>
  );
}

type Channels = { left: number; center: number; right: number };

function ChannelCompare({
  team,
  pred,
  actual,
}: {
  team: TeamInfo;
  pred: Channels;
  actual: Channels;
}) {
  const keys: (keyof Channels)[] = ["left", "center", "right"];
  const lbl = { left: "L", center: "C", right: "R" };
  return (
    <div>
      <p className="mb-2 text-center text-[12px] font-semibold" style={{ color: team.color }}>
        {team.name}
      </p>
      <div className="flex flex-col gap-1.5">
        {keys.map((k) => (
          <div key={k} className="flex items-center gap-2 text-[11px]">
            <span className="w-3 font-mono text-text-primary/45">{lbl[k]}</span>
            <span className="w-14 text-text-primary/55">You {pred[k]}%</span>
            <span className="text-text-primary/40">·</span>
            <span className="text-text-primary/75">Act {actual[k]}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Static mini pitch (attack → right) for the shot-map comparison. */
const W = 150;
const H = 105;
const PAD = 6;
const PX = W - PAD * 2;
const PY = H - PAD * 2;

function dotXY(d: ShotDotPrediction) {
  return {
    cx: PAD + ((d.x - 0.5) / 0.5) * PX,
    cy: PAD + d.y * PY,
  };
}

function MiniPitch({
  title,
  home,
  away,
  hC,
  aC,
}: {
  title: string;
  home: ShotDotPrediction[];
  away: ShotDotPrediction[];
  hC: string;
  aC: string;
}) {
  const render = (dots: ShotDotPrediction[], color: string) =>
    dots.map((d, i) => {
      const { cx, cy } = dotXY(d);
      return (
        <circle
          key={`${color}-${i}`}
          cx={cx}
          cy={cy}
          r={3}
          fill={d.isGoal ? color : `${color}33`}
          stroke={color}
          strokeWidth={1.2}
        />
      );
    });
  return (
    <div>
      <p className="mb-1 text-[11px] text-text-primary/45">{title}</p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-md border border-text-primary/[0.05] bg-text-primary/[0.015]"
      >
        <rect x={PAD} y={PAD} width={PX} height={PY} fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={1} />
        <line x1={PAD + PX} y1={PAD + PY * 0.35} x2={PAD + PX} y2={PAD + PY * 0.65} stroke="rgba(var(--fs-ink-rgb),0.15)" strokeWidth={2} />
        {render(home, hC)}
        {render(away, aC)}
      </svg>
    </div>
  );
}
