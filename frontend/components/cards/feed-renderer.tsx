import type { FeedCard } from "@/types/feed";
import { StatSpark } from "./stat-spark";
import { MiniShotMap } from "./mini-shot-map";
import { MatchResult } from "./match-result";
import { HeadToHead } from "./head-to-head";
import { DidYouKnow } from "./did-you-know";

export function FeedRenderer({ cards }: { cards: FeedCard[] }) {
  return (
    <div className="flex flex-col gap-[var(--spacing-card-gap)]">
      {cards.map((card, i) => (
        <div key={i} className="animate-fade-in" style={{ animationDelay: `${i * 60}ms` }}>
          {card.type === "stat-spark" && <StatSpark card={card} />}
          {card.type === "shot-map" && <MiniShotMap card={card} />}
          {card.type === "match-result" && <MatchResult card={card} />}
          {card.type === "h2h" && <HeadToHead card={card} />}
          {card.type === "did-you-know" && <DidYouKnow card={card} />}
        </div>
      ))}
    </div>
  );
}
