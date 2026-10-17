import Link from "next/link";
import Image from "next/image";
import type { HeadToHeadCard } from "@/types/feed";
import { slugify } from "@/lib/utils";

export function HeadToHead({ card }: { card: HeadToHeadCard }) {
  const slugA = slugify(card.playerA.normalized_name ?? card.playerA.name);
  const slugB = slugify(card.playerB.normalized_name ?? card.playerB.name);
  const aWins = card.valueA > card.valueB;
  const bWins = card.valueB > card.valueA;

  return (
    <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] p-5 border border-text-primary/[0.06]">
      <p className="text-text-muted text-xs uppercase tracking-wider mb-4 text-center">
        {card.stat} &middot; Head to Head
      </p>
      <div className="flex items-center justify-between">
        {/* Player A */}
        <Link
          href={`/player/${slugA}`}
          className="flex flex-col items-center gap-2 flex-1"
        >
          {card.playerA.photo_url && (
            <Image
              src={card.playerA.photo_url}
              alt={card.playerA.name}
              width={48}
              height={48}
              className="w-12 h-12 rounded-full object-cover bg-bg-elevated dark:bg-greys-700"
            />
          )}
          <p className="text-text-primary text-xs font-medium text-center">
            {card.playerA.name}
          </p>
          <p
            className={`text-2xl font-bold tabular-nums ${aWins ? "text-text-primary" : "text-text-secondary"}`}
          >
            {card.valueA}
          </p>
        </Link>

        <span className="text-text-muted text-sm font-medium">vs</span>

        {/* Player B */}
        <Link
          href={`/player/${slugB}`}
          className="flex flex-col items-center gap-2 flex-1"
        >
          {card.playerB.photo_url && (
            <Image
              src={card.playerB.photo_url}
              alt={card.playerB.name}
              width={48}
              height={48}
              className="w-12 h-12 rounded-full object-cover bg-bg-elevated dark:bg-greys-700"
            />
          )}
          <p className="text-text-primary text-xs font-medium text-center">
            {card.playerB.name}
          </p>
          <p
            className={`text-2xl font-bold tabular-nums ${bWins ? "text-text-primary" : "text-text-secondary"}`}
          >
            {card.valueB}
          </p>
        </Link>
      </div>
    </div>
  );
}
