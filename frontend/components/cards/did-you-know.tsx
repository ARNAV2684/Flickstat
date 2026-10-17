import Link from "next/link";
import Image from "next/image";
import type { DidYouKnowCard } from "@/types/feed";
import { slugify } from "@/lib/utils";

export function DidYouKnow({ card }: { card: DidYouKnowCard }) {
  const slug = slugify(card.player.normalized_name ?? card.player.name);

  return (
    <Link href={`/player/${slug}`}>
      <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] p-5 border border-text-primary/[0.06] hover:border-text-primary/[0.12] transition-colors">
        <p className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-2">
          Did you know?
        </p>
        <p className="text-text-primary text-sm leading-relaxed">
          {card.fact}
        </p>
        <div className="flex items-center gap-2 mt-3">
          {card.player.photo_url && (
            <Image
              src={card.player.photo_url}
              alt={card.player.name}
              width={24}
              height={24}
              className="w-6 h-6 rounded-full object-cover bg-bg-elevated dark:bg-greys-700"
            />
          )}
          <p className="text-text-muted text-xs">
            {card.player.team_name ?? card.player.team_name_ws}
          </p>
        </div>
      </div>
    </Link>
  );
}
