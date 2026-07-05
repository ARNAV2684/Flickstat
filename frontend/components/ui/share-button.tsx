"use client";

import { useCallback, useState } from "react";

interface ShareButtonProps {
  /** The player's profile URL path, e.g. "/player/erling-haaland" */
  playerSlug: string;
  /** Player name for the share title */
  playerName: string;
  /** Optional team colour for hover accent */
  colour?: string;
  /** Size variant */
  size?: "sm" | "md";
}

export function ShareButton({
  playerSlug,
  playerName,
  colour,
  size = "sm",
}: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = useCallback(
    async (e: React.MouseEvent) => {
      // Prevent the parent <Link> from navigating
      e.preventDefault();
      e.stopPropagation();

      const url =
        typeof window !== "undefined"
          ? `${window.location.origin}/player/${playerSlug}`
          : `/player/${playerSlug}`;

      const shareData = {
        title: `${playerName} | FlickStat`,
        text: `Check out ${playerName}'s stats on FlickStat`,
        url,
      };

      // Try native share first (mobile), fall back to clipboard
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share(shareData);
          return;
        } catch {
          // User cancelled or share failed — fall through to clipboard
        }
      }

      // Clipboard fallback
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Last resort: prompt
        window.prompt("Copy this link:", url);
      }
    },
    [playerSlug, playerName],
  );

  const iconSize = size === "sm" ? 12 : 14;
  const padding = size === "sm" ? "p-1.5" : "p-2";

  return (
    <button
      onClick={handleShare}
      data-cursor="wrap"
      className={`${padding} rounded-full transition-all duration-200 group
        bg-text-primary/[0.04] hover:bg-text-primary/[0.1] active:scale-90
        border border-text-primary/[0.06] hover:border-text-primary/[0.15]`}
      style={
        colour
          ? ({ "--share-accent": `${colour}cc` } as React.CSSProperties)
          : undefined
      }
      aria-label={`Share ${playerName}'s profile`}
      title={copied ? "Link copied!" : "Share"}
    >
      {copied ? (
        /* Checkmark icon */
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          className="text-green-400"
        >
          <path
            d="M3.5 8.5L6.5 11.5L12.5 4.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        /* Share / arrow-up-from-bracket icon */
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          className="text-text-primary/30 group-hover:text-text-primary/60 transition-colors"
        >
          <path
            d="M8 2v8M4.5 5.5L8 2l3.5 3.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M3 10v2.5a1 1 0 001 1h8a1 1 0 001-1V10"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}
