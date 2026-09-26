import { ImageResponse } from "next/og";

import { getMatchBySlug } from "@/lib/queries/match";
import { BRAND_ACCENT, OG_HEIGHT, OG_WIDTH, OgFrame } from "@/lib/og/frame";

/**
 * The preview a match link shows in a group chat.
 *
 * Until now every match link unfurled with the one generic site image from
 * `app/opengraph-image.tsx`, so a shared Arsenal game and a shared Everton game
 * looked identical and neither looked worth opening.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const match = await getMatchBySlug(slug);

  if (!match) {
    return new Response("Match not found", { status: 404 });
  }

  const played = match.home_score !== null && match.away_score !== null;
  const homeColour = match.home_colour ?? BRAND_ACCENT;
  const awayColour = match.away_colour ?? "#888888";

  return new ImageResponse(
    (
      <OgFrame accent={homeColour} eyebrow={match.competition ?? undefined}>
        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 72px",
          }}
        >
          <TeamSide
            name={match.home_team}
            badge={match.home_badge_url}
            colour={homeColour}
          />

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "14px",
            }}
          >
            <span
              style={{
                fontSize: played ? "108px" : "52px",
                fontWeight: 800,
                color: "#ffffff",
                letterSpacing: "-2px",
              }}
            >
              {played ? `${match.home_score} - ${match.away_score}` : "vs"}
            </span>
            <span
              style={{
                fontSize: "15px",
                color: "rgba(255,255,255,0.4)",
                fontFamily: "ui-monospace, monospace",
                letterSpacing: "2px",
              }}
            >
              {formatMatchDate(match.match_date)}
            </span>
          </div>

          <TeamSide
            name={match.away_team}
            badge={match.away_badge_url}
            colour={awayColour}
          />
        </div>
      </OgFrame>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT },
  );
}

/**
 * `2026-09-20` is a database field, not a date anybody reads. The site already
 * shows match dates in en-GB elsewhere (`components/cards/match-result.tsx`),
 * so the preview matches that rather than inventing a third format.
 */
function formatMatchDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Satori needs explicit dimensions on images; it has no layout pass that can
 * discover them the way a browser does.
 */
function TeamSide({
  name,
  badge,
  colour,
}: {
  name: string;
  badge: string | null;
  colour: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "22px",
        width: "300px",
      }}
    >
      {badge ? (
        <img src={badge} width={128} height={128} style={{ objectFit: "contain" }} />
      ) : (
        <div
          style={{
            width: "128px",
            height: "128px",
            borderRadius: "64px",
            background: `${colour}33`,
            display: "flex",
          }}
        />
      )}
      <span
        style={{
          fontSize: "30px",
          fontWeight: 700,
          color: "rgba(255,255,255,0.92)",
          textAlign: "center",
        }}
      >
        {name}
      </span>
    </div>
  );
}
