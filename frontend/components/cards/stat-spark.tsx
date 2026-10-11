import Link from "next/link";
import Image from "next/image";
import type { StatSparkCard } from "@/types/feed";
import { slugify } from "@/lib/utils";
import { ShareButton } from "@/components/ui/share-button";

export function StatSpark({ card }: { card: StatSparkCard }) {
  const slug = slugify(card.player.normalized_name ?? card.player.name);

  return (
    <Link href={`/player/${slug}`}>
      <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] p-5 border border-text-primary/[0.06] hover:border-text-primary/[0.12] transition-colors">
        <p className="text-text-muted text-xs uppercase tracking-wider mb-1">
          #{card.rank} in EPL
        </p>
        <p className="text-text-primary text-4xl font-bold tabular-nums">
          {card.stat === "rating" ? card.value.toFixed(2) : card.value}
        </p>
        <p className="text-text-secondary text-sm mt-1">{card.label}</p>
        <div className="flex items-center gap-2 mt-3">
          {card.player.photo_url && (
            <Image
              src={card.player.photo_url}
              alt={card.player.name}
              width={32}
              height={32}
              className="w-8 h-8 rounded-full object-cover bg-bg-elevated dark:bg-greys-700"
            />
          )}
          <div>
            <p className="text-text-primary text-sm font-medium">
              {card.player.name}
            </p>
            <p className="text-text-muted text-xs">
              {card.player.team_name ?? card.player.team_name_ws}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {card.player.badge_url && (
              <Image
                src={card.player.badge_url}
                alt=""
                width={20}
                height={20}
                className="w-5 h-5"
              />
            )}
            <ShareButton
              playerSlug={slug}
              playerName={card.player.name}
              size="sm"
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
