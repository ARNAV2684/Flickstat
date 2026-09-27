import { ImageResponse } from "next/og";

import { getPlayerBySlug } from "@/lib/queries/player";
import { BRAND_ACCENT, OG_HEIGHT, OG_WIDTH, OgFrame } from "@/lib/og/frame";

/**
 * The preview a comparison link shows in a group chat.
 *
 * This is the card most likely to be sent mid-argument, so it leads with the
 * two faces and the two clubs rather than with numbers: the point of the tap
 * is to go and read the numbers.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slugA: string; slugB: string }> },
) {
  const { slugA, slugB } = await params;
  const [a, b] = await Promise.all([getPlayerBySlug(slugA), getPlayerBySlug(slugB)]);

  if (!a || !b) {
    return new Response("Players not found", { status: 404 });
  }

  return new ImageResponse(
    (
      <OgFrame accent={a.colour_primary ?? BRAND_ACCENT} eyebrow="Head to head">
        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 64px",
          }}
        >
          <PlayerSide
            name={a.name}
            team={a.team_name}
            photo={a.cutout_url || a.photo_url}
            colour={a.colour_primary ?? BRAND_ACCENT}
          />

          <span
            style={{
              fontSize: "40px",
              fontWeight: 800,
              color: "rgba(255,255,255,0.3)",
              fontFamily: "ui-monospace, monospace",
            }}
          >
            vs
          </span>

          <PlayerSide
            name={b.name}
            team={b.team_name}
            photo={b.cutout_url || b.photo_url}
            colour={b.colour_primary ?? "#888888"}
          />
        </div>
      </OgFrame>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT },
  );
}

function PlayerSide({
  name,
  team,
  photo,
  colour,
}: {
  name: string;
  team: string | null;
  photo: string | null;
  colour: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "18px",
        width: "380px",
      }}
    >
      {photo ? (
        <img
          src={photo}
          width={200}
          height={200}
          style={{ objectFit: "contain", objectPosition: "bottom" }}
        />
      ) : (
        <div
          style={{
            width: "200px",
            height: "200px",
            borderRadius: "100px",
            background: `${colour}33`,
            display: "flex",
          }}
        />
      )}
      <span
        style={{
          fontSize: "34px",
          fontWeight: 700,
          color: "#ffffff",
          textAlign: "center",
        }}
      >
        {name}
      </span>
      {team ? (
        <span style={{ fontSize: "19px", color: "rgba(255,255,255,0.45)" }}>{team}</span>
      ) : null}
    </div>
  );
}
