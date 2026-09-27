import { ImageResponse } from "next/og";

import { getTeamBySlug } from "@/lib/queries/team";
import { BRAND_ACCENT, OG_HEIGHT, OG_WIDTH, OgFrame } from "@/lib/og/frame";

/**
 * The preview a team link shows in a group chat.
 *
 * DELIBERATELY NO WIN/DRAW/LOSS RECORD. `get_team_by_slug` sums every finished
 * match a club has ever played, across competitions and seasons, which is why
 * `generateMetadata` on the team page takes its record from the standings
 * instead. A preview card is the worst place to print a number that is quietly
 * two seasons added together, so this one shows identity rather than a stat
 * that needs a footnote.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const team = await getTeamBySlug(slug);

  if (!team) {
    return new Response("Team not found", { status: 404 });
  }

  const colour = team.colour_primary ?? BRAND_ACCENT;
  const crest = team.badge_url ?? team.logo_url;

  return new ImageResponse(
    (
      <OgFrame accent={colour} eyebrow={team.league ?? undefined}>
        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            gap: "56px",
            padding: "0 72px",
          }}
        >
          {crest ? (
            <img src={crest} width={190} height={190} style={{ objectFit: "contain" }} />
          ) : (
            <div
              style={{
                width: "190px",
                height: "190px",
                borderRadius: "95px",
                background: `${colour}33`,
                display: "flex",
              }}
            />
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <span
              style={{
                fontSize: "62px",
                fontWeight: 800,
                color: "#ffffff",
                letterSpacing: "-1px",
              }}
            >
              {team.name}
            </span>
            {team.country ? (
              <span
                style={{
                  fontSize: "22px",
                  color: "rgba(255,255,255,0.45)",
                  fontFamily: "ui-monospace, monospace",
                  letterSpacing: "3px",
                  textTransform: "uppercase",
                }}
              >
                {team.country}
              </span>
            ) : null}
          </div>
        </div>
      </OgFrame>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT },
  );
}
