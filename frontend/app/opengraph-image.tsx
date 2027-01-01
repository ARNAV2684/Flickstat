import { ImageResponse } from "next/og";
import { LogoMark } from "@/lib/brand/logo-mark";
import { WC_THEME } from "@/lib/constants/wc";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Social preview card for the WC hub (root `/`). Next.js's file-convention
 * route — auto-wired into the root page's metadata with no changes needed in
 * layout.tsx. This is the single most-shared URL on the site.
 *
 * Static (no per-request data fetch) — same blue+gold FIFA glow + gold
 * "2026" accent as the live hub (see wc-shell.tsx / WC_THEME), so the share
 * card actually matches what you land on.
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
        {/* Blue + gold radial glow — the hub's signature "spark" */}
        <div
          style={{
            position: "absolute",
            top: "-200px",
            left: "-100px",
            width: "800px",
            height: "800px",
            borderRadius: "9999px",
            background: `radial-gradient(circle, ${WC_THEME.blue}40 0%, transparent 65%)`,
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
            background: `radial-gradient(circle, ${WC_THEME.gold}30 0%, transparent 65%)`,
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
            <div style={{ display: "flex", marginRight: "8px" }}>
              <LogoMark width={64} />
            </div>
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
              World Cup
            </span>
            <span
              style={{
                fontSize: "96px",
                fontWeight: 900,
                color: WC_THEME.gold,
                letterSpacing: "-2px",
              }}
            >
              2026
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
            Spain's title run — groups, bracket, squads, and advanced stats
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
            <span>Spain Champions</span>
            <span>·</span>
            <span>12 Groups</span>
            <span>·</span>
            <span>Full Bracket</span>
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
