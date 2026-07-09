"use client";

import { TextLoop } from "@/components/motion-primitives/text-loop";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcFunFactsData, WcQfFactsData } from "@/lib/queries/wc/hero-ticker";

interface WcHeroTickerProps {
  data: WcFunFactsData;
  qf: WcQfFactsData | null;
}

/** Bold accent span — gold for names, plain semibold for numbers. */
function Hi({ gold, children }: { gold?: boolean; children: React.ReactNode }) {
  return gold ? (
    <span style={{ color: WC_THEME.gold }} className="font-bold">
      {children}
    </span>
  ) : (
    <span className="text-text-primary font-semibold">{children}</span>
  );
}

/**
 * "Did you know?" facts — plain, fun, one-glance-readable, unlike the old
 * xA-per-90 / progressive-passes ticker (see get_wc_fun_facts' migration
 * comment for why). Each fact only renders once every field it needs is
 * present, since a fact can genuinely have no data yet (e.g. no hat-trick).
 *
 * `qf` adds a second, narrower set of facts scoped to ONLY the 8 teams
 * currently in the quarter-finals (get_wc_qf_facts) — additive, not a
 * replacement: the tournament-wide records above stay true forever even
 * after a team's eliminated, so they're never dropped in favour of these.
 */
export function WcHeroTicker({ data, qf }: WcHeroTickerProps) {
  const items: React.ReactNode[] = [];

  items.push(
    <span key="goals" className="inline">
      Did you know? <Hi>{data.total_goals}</Hi>{" "}
      goals have already flown in this World Cup — that&apos;s{" "}
      <Hi>{data.avg_goals_per_match}</Hi> a match!
    </span>,
  );

  if (data.fastest_player && data.fastest_minute != null && data.fastest_team && data.fastest_opponent) {
    items.push(
      <span key="fastest" className="inline">
        Fastest goal so far: <Hi gold>{data.fastest_player}</Hi> needed just{" "}
        <Hi>{data.fastest_minute}&apos;</Hi> to score for {data.fastest_team} against{" "}
        {data.fastest_opponent}!
      </span>,
    );
  }

  if (data.biggest_win_team && data.biggest_win_opponent && data.biggest_win_score != null) {
    items.push(
      <span key="win" className="inline">
        Biggest win so far: <Hi gold>{data.biggest_win_team}</Hi> thrashed{" "}
        {data.biggest_win_opponent}{" "}
        <Hi>
          {data.biggest_win_score}-{data.biggest_win_conceded}
        </Hi>
        !
      </span>,
    );
  }

  if (data.craziest_home && data.craziest_away && data.craziest_total != null) {
    items.push(
      <span key="crazy" className="inline">
        Wildest match so far: {data.craziest_home}{" "}
        <Hi>
          {data.craziest_home_score}-{data.craziest_away_score}
        </Hi>{" "}
        {data.craziest_away} — <Hi>{data.craziest_total}</Hi> goals in one game!
      </span>,
    );
  }

  if (data.youngest_player && data.youngest_age != null) {
    items.push(
      <span key="youngest" className="inline">
        <Hi gold>{data.youngest_player}</Hi>, just <Hi>{data.youngest_age}</Hi> years
        old, is the youngest player to score at this World Cup!
      </span>,
    );
  }

  if (data.hattrick_count > 0 && data.hattrick_player && data.hattrick_team) {
    items.push(
      <span key="hattrick" className="inline">
        <Hi>{data.hattrick_count}</Hi> hat-trick{data.hattrick_count === 1 ? "" : "s"}{" "}
        scored so far — <Hi gold>{data.hattrick_player}</Hi> bagged one for{" "}
        {data.hattrick_team}!
      </span>,
    );
  }

  if (data.shootout_count > 0) {
    items.push(
      <span key="shootouts" className="inline">
        <Hi>{data.shootout_count}</Hi> match{data.shootout_count === 1 ? " has" : "es have"}{" "}
        already been settled by a nail-biting penalty shootout!
      </span>,
    );
  }

  if (data.own_goal_count > 0) {
    items.push(
      <span key="owngoals" className="inline">
        <Hi>{data.own_goal_count}</Hi> own goal{data.own_goal_count === 1 ? "" : "s"}
        {" "}so far — even the world&apos;s best defenders have off days!
      </span>,
    );
  }

  if (qf && qf.combined_goals > 0) {
    items.push(
      <span key="qf-goals" className="inline">
        The 8 teams left in the quarter-finals have scored a combined{" "}
        <Hi>{qf.combined_goals}</Hi> goals so far!
      </span>,
    );
  }

  if (qf && qf.top_scorer_player && qf.top_scorer_team && qf.top_scorer_goals != null) {
    items.push(
      <span key="qf-scorer" className="inline">
        <Hi gold>{qf.top_scorer_player}</Hi> is the top scorer among the
        quarterfinalists, with <Hi>{qf.top_scorer_goals}</Hi> goals for{" "}
        {qf.top_scorer_team}!
      </span>,
    );
  }

  if (qf && qf.best_defense_team && qf.best_defense_conceded != null) {
    items.push(
      <span key="qf-defense" className="inline">
        <Hi gold>{qf.best_defense_team}</Hi> have the tightest defense left in the
        competition — just <Hi>{qf.best_defense_conceded}</Hi>{" "}
        goal{qf.best_defense_conceded === 1 ? "" : "s"} conceded!
      </span>,
    );
  }

  if (items.length === 0) return null;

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
