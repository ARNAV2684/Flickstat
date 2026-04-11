import { ImageResponse } from "@vercel/og";
import { getPlayerBySlug } from "@/lib/queries/player";
import { formatMarketValue } from "@/lib/utils/stats";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const player = await getPlayerBySlug(slug);

  if (!player) {
    return new Response("Player not found", { status: 404 });
  }

  const gradientFrom = player.colour_primary ?? "#2e2b2c";
  const rating = player.overall_rating_ws;

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "60px 80px",
          background: `linear-gradient(135deg, ${gradientFrom}60 0%, #202020 50%, #1A1819 100%)`,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "40px" }}>
          {/* Player photo */}
          {player.photo_url && (
            <img
              src={player.photo_url}
              width={160}
              height={160}
              style={{
                borderRadius: "50%",
                objectFit: "cover",
                border: "3px solid rgba(255,255,255,0.15)",
              }}
            />
          )}

          {/* Text content */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div
              style={{
                fontSize: "48px",
                fontWeight: 700,
                color: "#FFFFFF",
                lineHeight: 1.1,
              }}
            >
              {player.name}
            </div>
            <div
              style={{
                fontSize: "24px",
                color: "#A0A0B8",
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              {player.team_name}
              {player.position ? ` · ${player.position}` : ""}
            </div>

            {/* Stats row */}
            <div
              style={{
                display: "flex",
                gap: "32px",
                marginTop: "16px",
              }}
            >
              {player.goals_us != null && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span
                    style={{
                      fontSize: "40px",
                      fontWeight: 700,
                      color: "#FF4F38",
                    }}
                  >
                    {player.goals_us}
                  </span>
                  <span style={{ fontSize: "16px", color: "#606078" }}>
                    Goals
                  </span>
                </div>
              )}
              {player.assists_us != null && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span
                    style={{
                      fontSize: "40px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    {player.assists_us}
                  </span>
                  <span style={{ fontSize: "16px", color: "#606078" }}>
                    Assists
                  </span>
                </div>
              )}
              {rating != null && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span
                    style={{
                      fontSize: "40px",
                      fontWeight: 700,
                      color: rating >= 7.5 ? "#FF4F38" : "#FFFFFF",
                    }}
                  >
                    {rating.toFixed(2)}
                  </span>
                  <span style={{ fontSize: "16px", color: "#606078" }}>
                    Rating
                  </span>
                </div>
              )}
              {player.market_value_tm && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span
                    style={{
                      fontSize: "40px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    {formatMarketValue(player.market_value_tm)}
                  </span>
                  <span style={{ fontSize: "16px", color: "#606078" }}>
                    Value
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* FlickStat watermark */}
        <div
          style={{
            position: "absolute",
            bottom: "40px",
            right: "60px",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <span style={{ fontSize: "20px", fontWeight: 800, color: "#FF4F38" }}>
            flick
          </span>
          <span style={{ fontSize: "20px", fontWeight: 800, color: "#FFFFFF" }}>
            stat
          </span>
          <span style={{ fontSize: "16px", color: "#606078", marginLeft: "8px" }}>
            Stats that hit different.
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
