import { ImageResponse } from "next/og";
import { LogoMark } from "@/lib/brand/logo-mark";
import { getPlayerBySlug, getPlayerSeasons, getPlayerSeasonStats, resolvePlayerScope } from "@/lib/queries/player";
import { formatMarketValue } from "@/lib/utils/stats";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const identity = await getPlayerBySlug(slug);

  if (!identity) {
    return new Response("Player not found", { status: 404 });
  }

  // His newest season, the one his page opens on, for the numbers and the
  // caption alike. The profile's own numbers are blank for a player with none
  // in the season under way, so Jarrod Bowen's image had no stats on it.
  const seasons = await getPlayerSeasons(identity.lens_player_id);
  const scope = resolvePlayerScope(seasons);
  const season = seasons.find(
    (s) => s.competition_code === scope?.competitionCode && s.season_start_year === scope?.seasonStartYear,
  );
  const seasonStats = scope ? await getPlayerSeasonStats(identity.lens_player_id, scope) : null;
  const player = seasonStats ? { ...identity, ...seasonStats } : identity;
  const seasonCaption = season ? `${season.competition_name} ${season.season_label}` : "";

  const colour = player.colour_primary ?? "#2e2b2c";
  const colourSecondary = player.colour_secondary ?? "#ffffff";
  const rating = player.overall_rating_ws;
  const firstName = player.name.split(" ").slice(0, -1).join(" ") || player.name;
  const lastName = player.name.split(" ").slice(-1)[0];
  const position = player.position ?? "";
  const teamName = player.team_name ?? "";
  const marketValue = formatMarketValue(player.market_value_tm);

  // Build stat items
  const stats: { value: string; label: string }[] = [];
  if (player.goals_us != null) stats.push({ value: `${player.goals_us}`, label: "GOALS" });
  if (player.npxg_us != null) stats.push({ value: Number(player.npxg_us).toFixed(1), label: "NPXG" });
  if (player.assists_us != null) stats.push({ value: `${player.assists_us}`, label: "ASSISTS" });

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          background: "#0a0a0a",
          fontFamily: "system-ui, -apple-system, sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Team colour accent glow — top-left */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: `linear-gradient(135deg, ${colour}30 0%, transparent 50%)`,
          }}
        />

        {/* Subtle card border */}
        <div
          style={{
            position: "absolute",
            top: "24px",
            left: "24px",
            right: "24px",
            bottom: "24px",
            borderRadius: "24px",
            border: "1px solid rgba(255,255,255,0.06)",
            background: "rgba(255,255,255,0.018)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Glass sheen */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "50%",
              height: "50%",
              background: "linear-gradient(135deg, rgba(255,255,255,0.03) 0%, transparent 60%)",
              borderRadius: "24px 0 0 0",
            }}
          />

          {/* Main content area */}
          <div
            style={{
              display: "flex",
              flex: 1,
              padding: "48px 56px 32px",
              gap: "48px",
              alignItems: "center",
            }}
          >
            {/* Left: Player image */}
            <div
              style={{
                width: "440px",
                height: "280px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {(player.cutout_url || player.photo_url) && (
                <img
                  src={player.cutout_url || player.photo_url || ""}
                  width={260}
                  height={260}
                  style={{
                    objectFit: "contain",
                    objectPosition: "bottom",
                    opacity: 0.9,
                    filter: "drop-shadow(0 4px 24px rgba(0,0,0,0.5))",
                  }}
                />
              )}
            </div>

            {/* Right: Player info + stats */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minWidth: 0,
                justifyContent: "center",
              }}
            >
              {/* Name */}
              <div style={{ display: "flex", flexDirection: "column", marginBottom: "12px" }}>
                <span
                  style={{
                    fontSize: "22px",
                    fontWeight: 500,
                    color: "rgba(255,255,255,0.4)",
                    letterSpacing: "1px",
                  }}
                >
                  {firstName}
                </span>
                <span
                  style={{
                    fontSize: "56px",
                    fontWeight: 900,
                    color: "rgba(255,255,255,0.92)",
                    lineHeight: 1.05,
                    letterSpacing: "-1px",
                  }}
                >
                  {lastName}
                </span>
              </div>

              {/* Position + team */}
              <span
                style={{
                  fontSize: "18px",
                  color: "rgba(255,255,255,0.28)",
                  marginBottom: "28px",
                }}
              >
                {position}{position && teamName ? " · " : ""}{teamName}
              </span>

              {/* Stats row */}
              <div style={{ display: "flex", gap: "40px" }}>
                {stats.map((s) => (
                  <div key={s.label} style={{ display: "flex", flexDirection: "column" }}>
                    <span
                      style={{
                        fontSize: "44px",
                        fontWeight: 900,
                        color: "rgba(255,255,255,0.88)",
                        lineHeight: 1,
                        fontFamily: "ui-monospace, monospace",
                      }}
                    >
                      {s.value}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "rgba(255,255,255,0.2)",
                        letterSpacing: "2px",
                        marginTop: "6px",
                        fontFamily: "ui-monospace, monospace",
                      }}
                    >
                      {s.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Market value + badge */}
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "24px" }}>
                {player.market_value_tm && (
                  <span
                    style={{
                      padding: "4px 12px",
                      borderRadius: "9999px",
                      fontSize: "14px",
                      fontWeight: 700,
                      background: `${colour}30`,
                      color: `${colour}ee`,
                    }}
                  >
                    {marketValue}
                  </span>
                )}
                {player.badge_url && (
                  <img
                    src={player.badge_url}
                    width={28}
                    height={28}
                    style={{ objectFit: "contain", opacity: 0.5 }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Bottom bar: watermark + accent line */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 56px 20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <div style={{ display: "flex", marginRight: "4px" }}>
                <LogoMark width={34} />
              </div>
              <span style={{ fontSize: "16px", fontWeight: 800, color: "#FF4F38" }}>flick</span>
              <span style={{ fontSize: "16px", fontWeight: 800, color: "rgba(255,255,255,0.85)" }}>stat</span>
              <span
                style={{
                  fontSize: "11px",
                  color: "rgba(255,255,255,0.12)",
                  marginLeft: "8px",
                  fontFamily: "ui-monospace, monospace",
                  letterSpacing: "2px",
                  textTransform: "uppercase",
                }}
              >
                {seasonCaption}
              </span>
            </div>
            <span
              style={{
                fontSize: "13px",
                color: "rgba(255,255,255,0.2)",
              }}
            >
              flickstat.com
            </span>
          </div>

          {/* Bottom accent line */}
          <div
            style={{
              height: "3px",
              background: `linear-gradient(90deg, transparent, ${colour}50, transparent)`,
            }}
          />
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
