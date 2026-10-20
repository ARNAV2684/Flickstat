import Image from "next/image";
import Link from "next/link";
import type { SearchResult, TeamSearchResult } from "@/lib/queries/search";
import { slugify } from "@/lib/utils";

/**
 * One result in the desktop search modal, player or team.
 *
 * The row takes a flat, serialisable `SearchRowItem` rather than the two RPC
 * shapes, so the modal can keep a "Recent" list in localStorage and render it
 * through exactly the same component as live results.
 */
export interface SearchRowItem {
  kind: "player" | "team";
  /** lens_player_id / lens_team_id — unique within a kind. */
  id: string;
  name: string;
  href: string;
  image: string | null;
  /** Small crest drawn before the subtitle (a player's club badge). */
  badge: string | null;
  /** Fallback disc colour for a badge-less team. */
  colour: string | null;
  /** Rendered with a dot between each part, empty parts dropped. */
  subtitle: (string | null)[];
}

export function playerRowItem(p: SearchResult): SearchRowItem {
  // Same slug + href rules as PlayerSearchCard; the modal only searches EPL.
  const slug = p.slug ?? slugify(p.normalized_name ?? p.name);
  return {
    kind: "player",
    id: p.lens_player_id,
    name: p.name,
    href: p.source === "wc" ? `/worldcup/player/${slug}` : `/player/${slug}`,
    image: p.cutout_url ?? p.photo_url,
    badge: p.badge_url,
    colour: null,
    subtitle: [p.team_name, p.position],
  };
}

export function teamRowItem(t: TeamSearchResult): SearchRowItem {
  return {
    kind: "team",
    id: t.lens_team_id,
    name: t.name,
    href: `/team/${t.normalized_name.replace(/ /g, "-")}`,
    image: t.badge_url,
    badge: null,
    colour: t.colour_primary,
    subtitle: [t.league, "Club"],
  };
}

interface Props {
  item: SearchRowItem;
  /** Keyboard highlight from the modal's arrow-key navigation. */
  active?: boolean;
  onSelect?: (item: SearchRowItem) => void;
  onHover?: () => void;
}

export function SearchResultRow({
  item,
  active = false,
  onSelect,
  onHover,
}: Props) {
  const parts = item.subtitle.filter((s): s is string => Boolean(s));

  return (
    <Link
      href={item.href}
      onClick={() => onSelect?.(item)}
      onMouseMove={onHover}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      className={`group flex items-center gap-4 px-5 py-2 transition-colors ${
        active ? "bg-text-primary/[0.06]" : "hover:bg-text-primary/[0.04]"
      }`}
    >
      <RowImage item={item} />

      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-medium text-text-primary truncate">
          {item.name}
        </p>
        {parts.length > 0 && (
          <div className="mt-0.5 flex items-center gap-2 text-[13px] text-text-muted min-w-0">
            {item.badge && (
              <Image
                src={item.badge}
                alt=""
                width={16}
                height={16}
                className="w-4 h-4 object-contain shrink-0"
              />
            )}
            {parts.map((part, i) => (
              <span key={i} className="flex items-center gap-2 min-w-0">
                {i > 0 && (
                  <span
                    className="w-1 h-1 rounded-full bg-text-muted/60 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{part}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`shrink-0 text-text-muted transition-opacity ${
          active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        <path d="M9 18l6-6-6-6" />
      </svg>
    </Link>
  );
}

function RowImage({ item }: { item: SearchRowItem }) {
  if (item.kind === "player") {
    return item.image ? (
      <Image
        src={item.image}
        alt=""
        width={48}
        height={48}
        className="w-12 h-12 rounded-full object-cover object-top bg-bg-elevated dark:bg-greys-700 border border-text-primary/[0.08] shrink-0"
      />
    ) : (
      <div className="w-12 h-12 rounded-full bg-bg-elevated dark:bg-greys-700 shrink-0 flex items-center justify-center text-text-muted text-base font-medium">
        {item.name.charAt(0)}
      </div>
    );
  }

  return item.image ? (
    <Image
      src={item.image}
      alt=""
      width={48}
      height={48}
      className="w-12 h-12 object-contain shrink-0 p-1"
    />
  ) : (
    <div
      className="w-12 h-12 rounded-full shrink-0 flex items-center justify-center text-white text-base font-bold"
      style={{ background: item.colour ?? "#333" }}
    >
      {item.name.charAt(0)}
    </div>
  );
}
