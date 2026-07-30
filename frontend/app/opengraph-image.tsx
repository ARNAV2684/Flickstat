import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Social preview card for the homepage (root `/`) — now the Premier League
 * hub. Next.js's file-convention route, auto-wired into the root page's
 * metadata. The World Cup variant of this card moved to
 * `app/worldcup/opengraph-image.tsx` when `/` reverted to club football.
 *
 * Static (no per-request data fetch) — the FlickStat crimson accent glow +
 * "Stats that hit different." tagline, so the share card matches the hub.
 */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          background: "#1A1819",
          fontFamily: "system-ui, -apple-system, sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Crimson accent glow — FlickStat's signature spark */}
        <div
          style={{
            position: "absolute",
            top: "-200px",
            left: "-100px",
            width: "800px",
            height: "800px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, #FF4F3840 0%, transparent 65%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-250px",
            right: "-150px",
            width: "900px",
            height: "900px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, #FF4F3826 0%, transparent 65%)",
          }}
        />

        {/* Content */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: "64px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "28px",
            }}
          >
            <span style={{ fontSize: "22px", fontWeight: 800, color: "#FF4F38" }}>flick</span>
            <span style={{ fontSize: "22px", fontWeight: 800, color: "rgba(255,255,255,0.9)" }}>
              stat
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "baseline", gap: "18px" }}>
            <span
              style={{
                fontSize: "96px",
                fontWeight: 900,
                color: "rgba(255,255,255,0.95)",
                letterSpacing: "-2px",
              }}
            >
              Premier
            </span>
            <span
              style={{
                fontSize: "96px",
                fontWeight: 900,
                color: "#FF4F38",
                letterSpacing: "-2px",
              }}
            >
              League
            </span>
          </div>

          <span
            style={{
              marginTop: "20px",
              fontSize: "26px",
              color: "rgba(255,255,255,0.45)",
              textAlign: "center",
            }}
          >
            Shot maps, xG, heatmaps and gameweek leaders — stats that hit different
          </span>

          <div
            style={{
              display: "flex",
              gap: "36px",
              marginTop: "44px",
              fontSize: "18px",
              fontFamily: "ui-monospace, monospace",
              color: "rgba(255,255,255,0.3)",
              letterSpacing: "1px",
              textTransform: "uppercase",
            }}
          >
            <span>Title Race</span>
            <span>·</span>
            <span>Golden Boot</span>
            <span>·</span>
            <span>xG Analysis</span>
          </div>
        </div>

        <span
          style={{
            position: "absolute",
            bottom: "32px",
            right: "48px",
            fontSize: "16px",
            color: "rgba(255,255,255,0.25)",
          }}
        >
          flickstat.com
        </span>
      </div>
    ),
    size,
  );
}
