"use client";

import { TextLoop } from "@/components/motion-primitives/text-loop";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcHeroTickerData } from "@/lib/queries/wc/hero-ticker";

interface WcHeroTickerProps {
  data: WcHeroTickerData;
}

export function WcHeroTicker({ data }: WcHeroTickerProps) {
  const shotConversion = data.total_shots > 0 
    ? ((data.total_goals / data.total_shots) * 100).toFixed(1)
    : "0.0";

  const items = [
    // 1. World Cup Meta
    <span key="meta" className="inline">
      World Cup Meta: <span className="text-text-primary font-semibold">{data.total_goals}</span> Goals ·{" "}
      <span className="text-text-primary font-semibold">{shotConversion}%</span> Shot Conversion Rate
    </span>,
    
    // 2. Intensity Check
    <span key="intensity" className="inline">
      Intensity Check: <span className="text-text-primary font-semibold">{data.final_third_recoveries}</span> High Turnovers ·{" "}
      <span className="text-text-primary font-semibold">{data.avg_press_height}</span> Avg Press Height
    </span>,
    
    // 3. Scout Radar
    <span key="scout" className="inline">
      Scout Radar: <span style={{ color: WC_THEME.gold }} className="font-bold">{data.u21_prog_leader}</span> leads U21s with{" "}
      <span className="text-text-primary font-semibold">{data.u21_prog_passes}</span> Progressive Passes
    </span>,
    
    // 4. Structural Shifts
    <span key="tactical" className="inline">
      Structural Shifts: <span className="text-text-primary font-semibold">{data.back3_nations}</span> Nations using a Back 3 ·{" "}
      <span className="text-text-primary font-semibold">{data.formations_used}</span> Formations Used
    </span>,
    
    // 5. Defying the Data
    <span key="analytics" className="inline">
      Defying the Data: <span style={{ color: WC_THEME.gold }} className="font-bold">{data.xg_overperformer}</span> overperforming tournament xG by{" "}
      <span className="text-text-primary font-semibold">+{data.xg_delta}</span>
    </span>,
    
    // 6. Playmaker Focus
    <span key="playmaker" className="inline">
      Line Breakers: <span style={{ color: WC_THEME.gold }} className="font-bold">{data.mid_prog_leader}</span> leads midfielders with{" "}
      <span className="text-text-primary font-semibold">{data.mid_prog_passes}</span> Progressive Passes
    </span>,
    
    // 7. Fantasy/Punter Hook
    <span key="fantasy" className="inline">
      Hidden Value: <span style={{ color: WC_THEME.gold }} className="font-bold">{data.xa_leader}</span> generating{" "}
      <span className="text-text-primary font-semibold">{data.xa_per90}</span> xA per 90
    </span>,
    
    // 8. Defensive Anchor
    <span key="defensive" className="inline">
      Low-Block Slayers: <span style={{ color: WC_THEME.gold }} className="font-bold">{data.ft_pass_leader}</span> breaking lines with{" "}
      <span className="text-text-primary font-semibold">{data.ft_passes}</span> Final Third Passes
    </span>
  ];

  return (
    <div className="mt-3 px-4 text-center text-[12px] md:text-[15px] leading-snug text-text-primary/45 min-h-[1.5rem]">
      {/* whitespace-normal overrides TextLoop's default nowrap so long lines
          wrap (instead of overflowing the viewport) on mobile; max-width keeps
          wrapped lines tidy and centred. */}
      <TextLoop interval={4} className="block whitespace-normal max-w-[34rem] mx-auto">
        {items}
      </TextLoop>
    </div>
  );
}
