"use client";

import { useRef, useEffect, useMemo, useState } from "react";
import type { PlayerProfile, TouchEvent } from "@/types/player";
import type { StandingsRow } from "@/types/team";

interface CompareHeatmapProps {
  playerA: PlayerProfile;
  playerB: PlayerProfile;
  eventsA: TouchEvent[];
  eventsB: TouchEvent[];
  standings: StandingsRow[];
}

/* ─── Constants from TouchHeatmap ─── */
const HEAT_STOPS: [number, [number, number, number, number]][] = [
  [0.00, [0, 0, 0, 0]],         // transparent
  [0.08, [30, 60, 20, 60]],     // very faint olive edge
  [0.22, [80, 140, 30, 130]],   // dark yellow-green
  [0.40, [170, 200, 40, 175]],  // yellow-green
  [0.55, [235, 220, 55, 210]],  // yellow
  [0.72, [245, 170, 45, 225]],  // orange
  [0.86, [235, 90, 35, 240]],   // red-orange
  [1.00, [195, 25, 25, 255]],   // deep red
];

function heatColour(t: number): [number, number, number, number] {
  let lo = HEAT_STOPS[0];
  let hi = HEAT_STOPS[HEAT_STOPS.length - 1];
  for (let i = 0; i < HEAT_STOPS.length - 1; i++) {
    if (t >= HEAT_STOPS[i][0] && t <= HEAT_STOPS[i + 1][0]) {
      lo = HEAT_STOPS[i];
      hi = HEAT_STOPS[i + 1];
      break;
    }
  }
  const span = hi[0] - lo[0];
  const f = span === 0 ? 0 : (t - lo[0]) / span;
  return [
    Math.round(lo[1][0] + (hi[1][0] - lo[1][0]) * f),
    Math.round(lo[1][1] + (hi[1][1] - lo[1][1]) * f),
    Math.round(lo[1][2] + (hi[1][2] - lo[1][2]) * f),
    Math.round(lo[1][3] + (hi[1][3] - lo[1][3]) * f),
  ];
}

function adaptiveSampleParams(touchCount: number) {
  if (touchCount >= 300) return { stampRadius: 22, blurRadius: 5 };
  if (touchCount >= 100) return { stampRadius: 28, blurRadius: 6 };
  if (touchCount >= 50)  return { stampRadius: 34, blurRadius: 8 };
  return { stampRadius: 30, blurRadius: 7 };
}

/**
 * Render a single heatmap pitch (horizontal or vertical)
 */
function HeatmapPitch({ 
  events, 
  isVertical = false 
}: { 
  events: TouchEvent[]; 
  isVertical?: boolean 
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Fixed internal resolution
    const W = isVertical ? 544 : 840;
    const H = isVertical ? 840 : 544;
    canvas.width = W;
    canvas.height = H;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, W, H);
    if (events.length === 0) return;

    // Pitch padding (WhoScored 0-100 logic)
    const padX = isVertical ? W * (15 / 440) : W * (20 / 680);
    const padY = isVertical ? H * (20 / 680) : H * (15 / 440);
    const pitchW = W - padX * 2;
    const pitchH = H - padY * 2;

    // Pre-render disc stamp
    const { stampRadius, blurRadius } = adaptiveSampleParams(events.length);
    const STAMP_SIZE = stampRadius * 2;
    const stamp = document.createElement("canvas");
    stamp.width = STAMP_SIZE;
    stamp.height = STAMP_SIZE;
    const sctx = stamp.getContext("2d");
    if (sctx) {
      const sgrad = sctx.createRadialGradient(stampRadius, stampRadius, 0, stampRadius, stampRadius, stampRadius);
      sgrad.addColorStop(0, `rgba(0,0,0,0.15)`);
      sgrad.addColorStop(1, "rgba(0,0,0,0)");
      sctx.fillStyle = sgrad;
      sctx.fillRect(0, 0, STAMP_SIZE, STAMP_SIZE);
    }

    // Pass 1: Stamping
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d");
    if (!octx) return;
    octx.globalCompositeOperation = "lighter";
    
    for (const t of events) {
      let cx, cy;
      if (isVertical) {
        // Vertical (Attacking Up): 
        // WS x (0-100) maps to canvas y (H to 0)
        // WS y (0-100) maps to canvas x (W to 0 because y=100 is left)
        cx = padX + ((100 - t.y) / 100) * pitchW;
        cy = padY + ((100 - t.x) / 100) * pitchH;
      } else {
        // Horizontal:
        // WS x (0-100) maps to canvas x (0 to W)
        // WS y (0-100) maps to canvas y (H to 0)
        cx = padX + (t.x / 100) * pitchW;
        cy = padY + ((100 - t.y) / 100) * pitchH;
      }
      octx.drawImage(stamp, cx - stampRadius, cy - stampRadius);
    }

    // Pass 2: Blur
    const blurred = document.createElement("canvas");
    blurred.width = W;
    blurred.height = H;
    const bctx = blurred.getContext("2d");
    if (!bctx) return;
    bctx.filter = `blur(${blurRadius}px)`;
    bctx.drawImage(off, 0, 0);

    // Pass 3: Colour mapping
    const imgData = bctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    let maxAlpha = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > maxAlpha) maxAlpha = d[i];
    const normaliser = Math.max(maxAlpha, 40);
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 5) { d[i + 3] = 0; continue; }
      const [r, g, b, alpha] = heatColour(Math.min(a / normaliser, 1));
      d[i] = r; d[i+1] = g; d[i+2] = b; d[i+3] = alpha;
    }
    bctx.putImageData(imgData, 0, 0);

    ctx.drawImage(blurred, 0, 0);
  }, [events, isVertical]);

  return (
    <div 
      className="relative w-full rounded-lg overflow-hidden border border-white/[0.06]"
      style={{
        aspectRatio: isVertical ? "68 / 105" : "105 / 68",
        background: "linear-gradient(180deg, #16372a 0%, #123024 50%, #16372a 100%)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05), inset 0 0 40px rgba(0,0,0,0.35)",
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full z-[1]" />
      
      {/* SVG Pitch Markings */}
      <svg 
        viewBox={isVertical ? "0 0 440 680" : "0 0 680 440"} 
        className="absolute inset-0 w-full h-full pointer-events-none z-[2]"
        preserveAspectRatio="none"
      >
        {isVertical ? (
          <>
            {/* Vertical Pitch (Attacking Up) */}
            <rect x="15" y="20" width="410" height="640" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
            <line x1="15" y1="340" x2="425" y2="340" stroke="rgba(255,255,255,0.15)" strokeWidth="1" strokeDasharray="6 4" />
            <circle cx="220" cy="340" r="56" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            {/* Top Box (Opponent) */}
            <rect x="130" y="20" width="180" height="88" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            <rect x="173" y="20" width="94" height="40" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" />
            {/* Bottom Box (Own) */}
            <rect x="130" y="572" width="180" height="88" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            <rect x="173" y="620" width="94" height="40" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" />
          </>
        ) : (
          <>
            {/* Horizontal Pitch */}
            <rect x="20" y="15" width="640" height="410" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
            <line x1="340" y1="15" x2="340" y2="425" stroke="rgba(255,255,255,0.15)" strokeWidth="1" strokeDasharray="6 4" />
            <circle cx="340" cy="220" r="56" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            {/* Left Box */}
            <rect x="20" y="130" width="88" height="180" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            {/* Right Box */}
            <rect x="572" y="130" width="88" height="180" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
          </>
        )}
      </svg>
    </div>
  );
}

export function CompareHeatmap({ playerA, playerB, eventsA, eventsB, standings }: CompareHeatmapProps) {
  const [opponentFilter, setOpponentFilter] = useState<string>("all");
  const [isOpponentMenuOpen, setIsOpponentMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpponentMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Team badge mapping with fuzzy name matching
  const teamBadges = useMemo(() => {
    const map: Record<string, string> = {};
    
    // Hardcoded overrides for short names vs full names
    const overrides: Record<string, string> = {
      "Wolves": "Wolverhampton Wanderers",
      "Tottenham": "Tottenham Hotspur",
      "Brighton": "Brighton & Hove Albion",
      "West Ham": "West Ham United",
      "Bournemouth": "AFC Bournemouth",
      "Sunderland": "Sunderland AFC",
      "Newcastle": "Newcastle United",
      "Leicester": "Leicester City", // Just in case
    };

    standings.forEach(s => {
      // 1. Map the full name
      map[s.team_name] = s.badge_url || "";
      
      // 2. Map common simplified variants
      const simple = s.team_name
        .replace(/ FC$/i, "")
        .replace(/^AFC /i, "")
        .replace(/ United$/i, "")
        .replace(/ Wanderers$/i, "")
        .replace(/ Hotspur$/i, "")
        .replace(/ & Hove Albion$/i, "")
        .trim();
      
      if (!map[simple]) map[simple] = s.badge_url || "";
    });

    // 3. Apply explicit overrides
    Object.entries(overrides).forEach(([short, full]) => {
      if (map[full] && !map[short]) {
        map[short] = map[full];
      }
    });

    return map;
  }, [standings]);

  // Get all unique opponents played against by either player
  const uniqueOpponents = useMemo(() => {
    const opponents = new Set<string>();
    const addOpponent = (e: TouchEvent, ownTeam: string | null) => {
      if (e.home_team && e.home_team !== ownTeam) opponents.add(e.home_team);
      if (e.away_team && e.away_team !== ownTeam) opponents.add(e.away_team);
    };
    eventsA.forEach(e => addOpponent(e, playerA.team_name));
    eventsB.forEach(e => addOpponent(e, playerB.team_name));

    // Filter out the teams that the two players are currently from
    const filtered = Array.from(opponents).filter(opp => 
      opp !== playerA.team_name && opp !== playerB.team_name
    );

    return filtered.sort();
  }, [eventsA, eventsB, playerA.team_name, playerB.team_name]);

  /**
   * Filter out corner-flag touches (WhoScored 0-100 coords).
   * Corner kicks are taken from the four pitch corners — (0,0), (0,100), (100,0), (100,100).
   * We exclude these to prevent misleading "red blobs" in the corners for corner-takers.
   */
  function isLikelyCornerKick(t: { x: number; y: number }): boolean {
    const NEAR_CORNER = 3;
    return (
      (t.x <= NEAR_CORNER || t.x >= 100 - NEAR_CORNER) &&
      (t.y <= NEAR_CORNER || t.y >= 100 - NEAR_CORNER)
    );
  }

  // Filter events based on selected opponent and exclude corner kicks
  const filterEvents = (events: TouchEvent[], ownTeam: string | null) => {
    return events.filter(e => {
      // 1. Filter out corner kicks
      if (isLikelyCornerKick(e)) return false;

      // 2. Filter by opponent
      if (opponentFilter !== "all") {
        const opp = e.home_team === ownTeam ? e.away_team : e.home_team;
        if (opp !== opponentFilter) return false;
      }
      return true;
    });
  };

  const filteredEventsA = useMemo(() => filterEvents(eventsA, playerA.team_name), [eventsA, opponentFilter, playerA.team_name]);
  const filteredEventsB = useMemo(() => filterEvents(eventsB, playerB.team_name), [eventsB, opponentFilter, playerB.team_name]);

  // Count unique matches in the filtered sets
  const matchCountA = useMemo(() => {
    const dates = new Set(filteredEventsA.map(e => e.match_date).filter(Boolean));
    return dates.size;
  }, [filteredEventsA]);

  const matchCountB = useMemo(() => {
    const dates = new Set(filteredEventsB.map(e => e.match_date).filter(Boolean));
    return dates.size;
  }, [filteredEventsB]);

  // Mobile: Side-by-side vertical
  // Desktop: Side-by-side horizontal
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold">
          Season Heatmap
        </h2>
        
        {/* Filters */}
        <div className="flex items-center gap-2">
          {/* Opponent Filter - Custom Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsOpponentMenuOpen(!isOpponentMenuOpen)}
              className="flex items-center gap-2 bg-white/[0.03] border border-white/10 rounded-md py-1.5 pl-2.5 pr-8 text-xs text-white/80 focus:outline-none hover:bg-white/[0.05] transition-colors min-w-[160px]"
            >
              {opponentFilter === "all" ? (
                <div className="w-4 h-4 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
                </div>
              ) : (
                <img 
                  src={teamBadges[opponentFilter]} 
                  alt={opponentFilter} 
                  className="w-4 h-4 object-contain"
                  onError={(e) => (e.currentTarget.style.display = 'none')}
                />
              )}
              <span className="truncate">{opponentFilter === "all" ? "All Opponents" : opponentFilter}</span>
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-white/40">
                <svg width="10" height="6" viewBox="0 0 10 6" fill="none" className={`transition-transform duration-200 ${isOpponentMenuOpen ? 'rotate-180' : ''}`}>
                  <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
            </button>

            {isOpponentMenuOpen && (
              <div className="absolute top-full left-0 mt-1 w-full max-h-[240px] overflow-y-auto bg-[#0b1015] border border-white/10 rounded-md shadow-2xl z-[50] scrollbar-thin scrollbar-thumb-white/10">
                <button
                  onClick={() => {
                    setOpponentFilter("all");
                    setIsOpponentMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-white/5 ${opponentFilter === "all" ? 'bg-white/[0.04] text-white' : 'text-white/60'}`}
                >
                  <div className="w-4 h-4 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
                  </div>
                  <span>All Opponents</span>
                </button>
                {uniqueOpponents.map(opp => (
                  <button
                    key={opp}
                    onClick={() => {
                      setOpponentFilter(opp);
                      setIsOpponentMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-white/5 ${opponentFilter === opp ? 'bg-white/[0.04] text-white' : 'text-white/60'}`}
                  >
                    <img 
                      src={teamBadges[opp]} 
                      alt={opp} 
                      className="w-4 h-4 object-contain"
                      onError={(e) => (e.currentTarget.style.display = 'none')}
                    />
                    <span className="truncate">{opp}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-4 sm:p-6 overflow-hidden">
        
        {/* Desktop View (Horizontal) */}
        <div className="hidden sm:grid grid-cols-2 gap-8 items-center">
          <div className="space-y-3">
            <p className="text-center text-xs font-medium text-white/40 uppercase tracking-wider">{playerA.name}</p>
            <HeatmapPitch events={filteredEventsA} />
            {opponentFilter !== "all" && (
              <p className="text-center text-[10px] text-white/25 uppercase tracking-widest font-medium">
                Featured in <span className="text-white/50 font-bold">{matchCountA}</span> {matchCountA === 1 ? 'match' : 'matches'}
              </p>
            )}
          </div>
          <div className="space-y-3">
            <p className="text-center text-xs font-medium text-white/40 uppercase tracking-wider">{playerB.name}</p>
            <HeatmapPitch events={filteredEventsB} />
            {opponentFilter !== "all" && (
              <p className="text-center text-[10px] text-white/25 uppercase tracking-widest font-medium">
                Featured in <span className="text-white/50 font-bold">{matchCountB}</span> {matchCountB === 1 ? 'match' : 'matches'}
              </p>
            )}
          </div>
        </div>

        {/* Mobile View (Vertical Side-by-Side) */}
        <div className="flex sm:hidden flex-col gap-6">
          <div className="flex items-stretch justify-center gap-2">
            <div className="flex-1 space-y-2">
              <p className="text-center text-[10px] font-medium text-white/40 uppercase tracking-tight truncate">{playerA.name.split(' ').pop()}</p>
              <HeatmapPitch events={filteredEventsA} isVertical />
            </div>

            {/* Arrow in middle */}
            <div className="flex flex-col items-center justify-center pt-6 px-1">
              <div className="flex flex-col items-center gap-1 opacity-20">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5M12 5l-7 7m7-7l7 7" />
                </svg>
                <span className="[writing-mode:vertical-lr] text-[8px] uppercase tracking-[0.2em] font-bold text-white">Attack</span>
              </div>
            </div>

            <div className="flex-1 space-y-2">
              <p className="text-center text-[10px] font-medium text-white/40 uppercase tracking-tight truncate">{playerB.name.split(' ').pop()}</p>
              <HeatmapPitch events={filteredEventsB} isVertical />
            </div>
          </div>

          {opponentFilter !== "all" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center">
                <p className="text-[9px] text-white/25 uppercase tracking-widest leading-tight">
                  {playerA.name.split(' ').pop()} <br/>
                  <span className="text-white/50 font-bold text-[10px]">{matchCountA}</span> {matchCountA === 1 ? 'match' : 'matches'}
                </p>
              </div>
              <div className="text-center">
                <p className="text-[9px] text-white/25 uppercase tracking-widest leading-tight">
                  {playerB.name.split(' ').pop()} <br/>
                  <span className="text-white/50 font-bold text-[10px]">{matchCountB}</span> {matchCountB === 1 ? 'match' : 'matches'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer: Legend */}
        <div className="mt-8 flex items-center justify-center gap-4">
          <span className="text-white/20 text-[10px] uppercase tracking-widest font-medium">Low</span>
          <div 
            className="w-32 h-1.5 rounded-full border border-white/[0.05]"
            style={{
              background: "linear-gradient(to right, rgba(30,60,20,0.4), rgba(170,200,40,0.7), rgba(235,220,55,0.85), rgba(245,170,45,0.9), rgba(235,90,35,0.95), rgb(195,25,25))"
            }}
          />
          <span className="text-white/20 text-[10px] uppercase tracking-widest font-medium">High</span>
        </div>
      </div>
    </div>
  );
}
