/**
 * The artwork on the dark side of the sign-in prompt: a bar chart drawn in
 * light, rising out of faint pitch markings. The bars are blurred into glow
 * columns with a crisp cap and a thin trend line across the tops, so it reads
 * as "stats" up close and as warm light from across the room.
 *
 * Pure SVG, no image request. Colours come from the orange and grey scales in
 * app/globals.css through `style` (SVG presentation attributes can't read CSS
 * custom properties; inline styles can).
 */

// x centre and height (0..1 of the panel) for each bar, left to right.
const BARS: Array<[x: number, h: number]> = [
  [36, 0.34],
  [92, 0.52],
  [148, 0.41],
  [204, 0.66],
  [260, 0.48],
  [316, 0.74],
  [372, 0.58],
];

const W = 400;
const H = 560;
const BAR_W = 46;

export function LoginPromptArt({ className }: { className?: string }) {
  const caps = BARS.map(([x, h]) => [x, H - h * H] as const);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="lp-bar" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--color-orange-50)" }} />
          <stop offset="0.28" style={{ stopColor: "var(--color-orange-400)" }} />
          <stop offset="0.7" style={{ stopColor: "var(--color-orange-600)" }} />
          <stop offset="1" style={{ stopColor: "var(--color-orange-900)", stopOpacity: 0 }} />
        </linearGradient>
        <filter id="lp-blur" x="-50%" y="-10%" width="200%" height="120%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <filter id="lp-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="lp-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.5 0" />
        </filter>
      </defs>

      {/* Pitch markings: halfway line, centre circle, a penalty box. */}
      <g fill="none" strokeWidth="1.5" style={{ stroke: "var(--color-greys-50)", strokeOpacity: 0.07 }}>
        <line x1="0" y1={H * 0.62} x2={W} y2={H * 0.62} />
        <circle cx={W / 2} cy={H * 0.62} r="78" />
        <rect x={W / 2 - 120} y="-2" width="240" height="120" />
        <rect x={W / 2 - 54} y="-2" width="108" height="44" />
      </g>

      {/* Glow columns. */}
      <g filter="url(#lp-blur)">
        {BARS.map(([x, h]) => (
          <rect
            key={x}
            x={x - BAR_W / 2}
            y={H - h * H}
            width={BAR_W}
            height={h * H + 20}
            fill="url(#lp-bar)"
          />
        ))}
      </g>

      {/* Trend line across the tops of the bars. */}
      <polyline
        points={caps.map(([x, y]) => `${x},${y}`).join(" ")}
        fill="none"
        strokeWidth="1.5"
        strokeLinejoin="round"
        style={{ stroke: "var(--color-orange-300)", strokeOpacity: 0.55 }}
      />

      {/* Caps: a soft halo under a crisp dot. */}
      {caps.map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="7" filter="url(#lp-glow)" style={{ fill: "var(--color-orange-400)" }} />
          <circle cx={x} cy={y} r="3" style={{ fill: "var(--color-orange-50)" }} />
        </g>
      ))}

      {/* Film grain, so the glow doesn't band. */}
      <rect width={W} height={H} filter="url(#lp-grain)" opacity="0.06" />
    </svg>
  );
}
