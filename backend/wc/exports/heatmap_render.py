"""
Pixel-faithful port of Flickstat's in-app touch heatmap
(frontend/components/player/touch-heatmap.tsx, paintTouches) to a static
PNG at the analyst's requested 105x68m aspect ratio.

This is NOT a KDE plot — it's a deliberate 1:1 port of the app's own
algorithm: additive per-touch radial "stamps" on an offscreen buffer,
a Gaussian blur pass, then an adaptive alpha->colour remap through a
fixed green->yellow->red heat ramp (HEAT_STOPS below, copied verbatim
from the TS source, not team-coloured). Every constant (stamp radius/
blur radius per touch-count bracket, the colour stops, the corner-kick
exclusion radius, the alpha normalisation floor) is copied from the TS
source so the exported image matches what's on-site for the same player/
match, just at export resolution instead of the app's 840x544 canvas.

Read-only rendering module — no DB access, no Flickstat app code touched.
"""

from pathlib import Path

import matplotlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter

# ─── export resolution — exactly 105:68 (2100 = 105*20, 1360 = 68*20),
# 2.5x the app's own 840x544 working canvas (840/544 is itself exactly
# 105/68), so every app-side pixel constant below is scaled by 2.5.
CANVAS_W = 2100
CANVAS_H = 1360
_APP_SCALE = CANVAS_W / 840  # == CANVAS_H / 544 == 2.5

# ─── pitch marking geometry — ported from the <svg viewBox="0 0 680 440">
# in touch-heatmap.tsx. preserveAspectRatio="none" there stretches X/Y
# independently to fill whatever aspect the container is; we replicate
# that by mapping each SVG coordinate through independent X/Y scale
# factors onto our own (different-ratio) canvas.
_SVG_W, _SVG_H = 680, 440


def _sx(v: float) -> float:
    return v / _SVG_W * CANVAS_W


def _sy(v: float) -> float:
    return v / _SVG_H * CANVAS_H


PAD_X = CANVAS_W * (20 / _SVG_W)
PAD_Y = CANVAS_H * (15 / _SVG_H)
PITCH_W = CANVAS_W - PAD_X * 2
PITCH_H = CANVAS_H - PAD_Y * 2

_LINE_SCALE = CANVAS_W / _SVG_W  # stroke-width scale vs the app's SVG

# ─── heat colour ramp — copied verbatim from HEAT_STOPS in
# touch-heatmap.tsx (transparent -> olive -> yellow-green -> yellow ->
# orange -> red-orange -> deep red).
_HEAT_STOPS = [
    (0.00, (0, 0, 0, 0)),
    (0.08, (30, 60, 20, 60)),
    (0.22, (80, 140, 30, 130)),
    (0.40, (170, 200, 40, 175)),
    (0.55, (235, 220, 55, 210)),
    (0.72, (245, 170, 45, 225)),
    (0.86, (235, 90, 35, 240)),
    (1.00, (195, 25, 25, 255)),
]


def _build_heat_lut(size: int = 256) -> np.ndarray:
    """t (0..1) -> RGBA lookup table, matching heatColour()'s piecewise-linear interpolation."""
    lut = np.zeros((size, 4), dtype=np.float64)
    for i in range(size):
        t = i / (size - 1)
        lo, hi = _HEAT_STOPS[0], _HEAT_STOPS[-1]
        for j in range(len(_HEAT_STOPS) - 1):
            if _HEAT_STOPS[j][0] <= t <= _HEAT_STOPS[j + 1][0]:
                lo, hi = _HEAT_STOPS[j], _HEAT_STOPS[j + 1]
                break
        span = hi[0] - lo[0]
        f = 0.0 if span == 0 else (t - lo[0]) / span
        lut[i] = [lo[1][k] + (hi[1][k] - lo[1][k]) * f for k in range(4)]
    return lut


_HEAT_LUT = _build_heat_lut()
_HEAT_LUT_U8 = _HEAT_LUT.astype(np.uint8)

BG_STOPS = [(0.0, (22, 55, 42)), (0.5, (18, 48, 36)), (1.0, (22, 55, 42))]

_FONT_DIR = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
FONT = str(_FONT_DIR / "DejaVuSansMono.ttf")
FONT_BOLD = str(_FONT_DIR / "DejaVuSansMono-Bold.ttf")


def is_corner_kick(x: float, y: float, near: float = 3) -> bool:
    """Ported from isLikelyCornerKick — excludes set-piece delivery spam
    from the four pitch corners so a corner-taker's heatmap reflects their
    open-play zone, not just the corner flag."""
    return (x <= near or x >= 100 - near) and (y <= near or y >= 100 - near)


def classify_zone(x: float, y: float) -> tuple[str, str]:
    """Ported from classifyZone — (full, abbr)."""
    flipped_y = 100 - y
    is_left = flipped_y < 33
    is_right = flipped_y > 67

    if x >= 83:
        if 30 <= y <= 70:
            return "Box", "Box"
        return ("Left wing (final third)", "LW") if is_left else ("Right wing (final third)", "RW")
    if x >= 66:
        if is_left:
            return "Left half-space", "LHS"
        if is_right:
            return "Right half-space", "RHS"
        return "AMC", "AMC"
    if x >= 50:
        if is_left:
            return "Left midfield", "LM"
        if is_right:
            return "Right midfield", "RM"
        return "Central midfield", "CM"
    if x >= 33:
        if is_left:
            return "Left deep", "LD"
        if is_right:
            return "Right deep", "RD"
        return "Defensive midfield", "DM"
    if x >= 17:
        if is_left:
            return "Left CB zone", "LCB"
        if is_right:
            return "Right CB zone", "RCB"
        return "Centre-back", "CB"
    return "Goalkeeper zone", "GK"


def compute_stats(touches: list[tuple[float, float]], is_goalkeeper: bool = False) -> dict:
    """Ported from computeStats — touch count / dominant zone / attacking-half %."""
    total = len(touches)
    if total == 0:
        return {"total": 0, "main_zone": "—", "att_pct": 0}
    att_half = sum(1 for x, _ in touches if x >= 50)
    att_pct = round(att_half / total * 100)

    zone_counts: dict[str, int] = {}
    for x, y in touches:
        _, abbr = classify_zone(x, y)
        if not is_goalkeeper and abbr == "GK":
            flipped_y = 100 - y
            abbr = "LCB" if flipped_y < 33 else "RCB" if flipped_y > 67 else "CB"
        zone_counts[abbr] = zone_counts.get(abbr, 0) + 1
    main_zone = max(zone_counts.items(), key=lambda kv: kv[1])[0]

    return {"total": total, "main_zone": main_zone, "att_pct": att_pct}


def _adaptive_sample_params(touch_count: int) -> tuple[float, float]:
    """Ported from adaptiveSampleParams, scaled from the app's 840x544
    working canvas up to our export resolution via _APP_SCALE."""
    if touch_count >= 300:
        r, b = 22, 5
    elif touch_count >= 100:
        r, b = 28, 6
    elif touch_count >= 50:
        r, b = 34, 8
    elif touch_count >= 10:
        r, b = 38, 10
    else:
        r, b = 30, 7
    return r * _APP_SCALE, b * _APP_SCALE


def _paint_heatmap_layer(touches: list[tuple[float, float]]) -> np.ndarray:
    """Ported from paintTouches' 3-pass pipeline (stamp -> blur -> recolour).
    Returns an (H, W, 4) uint8 RGBA array, alpha zero outside the pitch rect."""
    W, H = CANVAS_W, CANVAS_H
    buf = np.zeros((H, W), dtype=np.float64)
    if not touches:
        return np.zeros((H, W, 4), dtype=np.uint8)

    stamp_radius, blur_radius = _adaptive_sample_params(len(touches))
    stamp_intensity = 0.15

    stamp_size = int(round(stamp_radius * 2))
    yy, xx = np.mgrid[0:stamp_size, 0:stamp_size]
    dist = np.sqrt((xx - stamp_radius) ** 2 + (yy - stamp_radius) ** 2)
    stamp = np.clip(1 - dist / stamp_radius, 0, 1) * stamp_intensity * 255

    for x, y in touches:
        px = PAD_X + (x / 100) * PITCH_W
        py = PAD_Y + ((100 - y) / 100) * PITCH_H
        x0 = int(round(px - stamp_radius))
        y0 = int(round(py - stamp_radius))
        x1, y1 = x0 + stamp_size, y0 + stamp_size
        sx0, sy0 = max(0, -x0), max(0, -y0)
        bx0, by0 = max(0, x0), max(0, y0)
        bx1, by1 = min(W, x1), min(H, y1)
        if bx1 <= bx0 or by1 <= by0:
            continue
        sx1 = sx0 + (bx1 - bx0)
        sy1 = sy0 + (by1 - by0)
        buf[by0:by1, bx0:bx1] += stamp[sy0:sy1, sx0:sx1]

    # canvas 2D "lighter" (additive) compositing clamps each 8-bit channel
    # at 255 per draw call — clamp once here (equivalent, since accumulation
    # never decreases before the blur pass) so genuinely saturated spots
    # don't out-compete each other in the normalisation step below.
    buf = np.clip(buf, 0, 255)

    # CSS `filter: blur(Npx)` == feGaussianBlur stdDeviation=N
    buf = gaussian_filter(buf, sigma=blur_radius)

    max_alpha = float(buf.max())
    normaliser = max(max_alpha, 40.0)
    t = np.clip(buf / normaliser, 0, 1)

    idx = np.clip((t * (len(_HEAT_LUT) - 1)).round().astype(int), 0, len(_HEAT_LUT) - 1)
    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    rgba[..., 0] = _HEAT_LUT_U8[idx, 0]
    rgba[..., 1] = _HEAT_LUT_U8[idx, 1]
    rgba[..., 2] = _HEAT_LUT_U8[idx, 2]
    rgba[..., 3] = _HEAT_LUT_U8[idx, 3]
    rgba[..., 3] = np.where(buf < 5, 0, rgba[..., 3])  # matches `if (alpha < 5) d[i+3] = 0`

    # ctx.clip() to the pitch rect before the final composite in the JS version
    mask = np.zeros((H, W), dtype=bool)
    y0, y1 = int(round(PAD_Y)), int(round(PAD_Y + PITCH_H))
    x0, x1 = int(round(PAD_X)), int(round(PAD_X + PITCH_W))
    mask[y0:y1, x0:x1] = True
    rgba[..., 3] = np.where(mask, rgba[..., 3], 0)

    return rgba


def _render_pitch_background() -> Image.Image:
    """3-stop vertical gradient, matching the app's CSS pitch-container background."""
    h_stops = np.linspace(0, 1, CANVAS_H)
    colours = np.zeros((CANVAS_H, 3), dtype=np.float64)
    for i, t in enumerate(h_stops):
        lo, hi = BG_STOPS[0], BG_STOPS[-1]
        for j in range(len(BG_STOPS) - 1):
            if BG_STOPS[j][0] <= t <= BG_STOPS[j + 1][0]:
                lo, hi = BG_STOPS[j], BG_STOPS[j + 1]
                break
        span = hi[0] - lo[0]
        f = 0.0 if span == 0 else (t - lo[0]) / span
        colours[i] = [lo[1][k] + (hi[1][k] - lo[1][k]) * f for k in range(3)]
    arr = np.repeat(colours[:, None, :], CANVAS_W, axis=1).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB").convert("RGBA")


def _quad_bezier(p0, p1, p2, n=24) -> list[tuple[float, float]]:
    pts = []
    for i in range(n + 1):
        t = i / n
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
        pts.append((x, y))
    return pts


def _white(alpha: float) -> tuple[int, int, int, int]:
    return (255, 255, 255, round(alpha * 255))


def _draw_dashed_line(draw: ImageDraw.ImageDraw, x, y0, y1, colour, width, dash=6, gap=4):
    scale = _LINE_SCALE
    dash, gap = dash * scale, gap * scale
    y = y0
    while y < y1:
        y_end = min(y + dash, y1)
        draw.line([(x, y), (x, y_end)], fill=colour, width=round(width))
        y += dash + gap


def _draw_pitch_markings(img: Image.Image) -> None:
    """Ported from the <svg> pitch markings in touch-heatmap.tsx, mapped
    through _sx/_sy so the (differently-authored) 680x440 geometry lands
    correctly on our 105:68 canvas — same non-uniform stretch the app's
    own preserveAspectRatio="none" does."""
    draw = ImageDraw.Draw(img, "RGBA")
    ls = _LINE_SCALE

    # Alpha/width boosted vs the app's own values (0.15-0.28) — drawn on
    # top of the heat layer now (see caller), but a static export still
    # benefits from more contrast than the interactive app needs, since
    # there's no zoom/hover to compensate for faint lines.
    # pitch outline
    draw.rectangle(
        [_sx(20), _sy(15), _sx(660), _sy(425)],
        outline=_white(0.5), width=round(1.8 * ls),
    )
    # centre line (dashed)
    _draw_dashed_line(draw, _sx(340), _sy(15), _sy(425), _white(0.42), 1.3 * ls)
    # centre circle + spot
    r = _sx(56) - _sx(0)
    draw.ellipse([_sx(340) - r, _sy(220) - r, _sx(340) + r, _sy(220) + r], outline=_white(0.42), width=round(1.3 * ls))
    spot_r = _sx(3) - _sx(0)
    draw.ellipse([_sx(340) - spot_r, _sy(220) - spot_r, _sx(340) + spot_r, _sy(220) + spot_r], fill=_white(0.6))

    # left penalty area + six-yard + spot + arc
    draw.rectangle([_sx(20), _sy(130), _sx(108), _sy(310)], outline=_white(0.42), width=round(1.3 * ls))
    draw.rectangle([_sx(20), _sy(173), _sx(60), _sy(267)], outline=_white(0.38), width=round(1.2 * ls))
    lp_r = _sx(3) - _sx(0)
    draw.ellipse([_sx(108) - lp_r, _sy(220) - lp_r, _sx(108) + lp_r, _sy(220) + lp_r], fill=_white(0.6))
    arc = [(_sx(px), _sy(py)) for px, py in _quad_bezier((108, 173), (158, 220), (108, 267))]
    draw.line(arc, fill=_white(0.38), width=round(1.2 * ls))

    # right penalty area + six-yard + spot + arc
    draw.rectangle([_sx(572), _sy(130), _sx(660), _sy(310)], outline=_white(0.42), width=round(1.3 * ls))
    draw.rectangle([_sx(620), _sy(173), _sx(660), _sy(267)], outline=_white(0.38), width=round(1.2 * ls))
    rp_r = _sx(3) - _sx(0)
    draw.ellipse([_sx(572) - rp_r, _sy(220) - rp_r, _sx(572) + rp_r, _sy(220) + rp_r], fill=_white(0.6))
    arc = [(_sx(px), _sy(py)) for px, py in _quad_bezier((572, 173), (522, 220), (572, 267))]
    draw.line(arc, fill=_white(0.38), width=round(1.2 * ls))

    # goals
    draw.rectangle([_sx(4), _sy(193), _sx(20), _sy(247)], outline=_white(0.55), width=round(2.0 * ls))
    draw.rectangle([_sx(660), _sy(193), _sx(676), _sy(247)], outline=_white(0.55), width=round(2.0 * ls))


def render_player_heatmap(
    touches: list[tuple[float, float]],
    player_name: str,
    team_name: str,
    is_goalkeeper: bool = False,
) -> Image.Image:
    """touches: raw (x, y) WhoScored 0-100 coords, unfiltered — corner-kick
    exclusion is applied here (matches the app: always-on, not a toggle).
    Returns a finished, labelled RGBA PNG ready to save."""
    open_play = [(x, y) for x, y in touches if not is_corner_kick(x, y)]
    stats = compute_stats(open_play, is_goalkeeper)

    MARGIN = 60
    HEADER_H = 170
    FOOTER_H = 130
    card_w = CANVAS_W + MARGIN * 2
    card_h = CANVAS_H + HEADER_H + FOOTER_H

    card = Image.new("RGBA", (card_w, card_h), (10, 10, 10, 255))
    draw = ImageDraw.Draw(card, "RGBA")

    f_name = ImageFont.truetype(FONT_BOLD, 42)
    f_sub = ImageFont.truetype(FONT, 26)
    f_stat = ImageFont.truetype(FONT_BOLD, 34)
    f_stat_label = ImageFont.truetype(FONT, 20)
    f_small = ImageFont.truetype(FONT, 22)

    draw.text((MARGIN, 34), player_name, font=f_name, fill=(232, 232, 232, 255))
    draw.text((MARGIN, 88), f"{team_name} · excl. corners", font=f_sub, fill=(255, 255, 255, 64))

    stat_defs = [(str(stats["total"]), "touches"), (stats["main_zone"], "main zone"), (f"{stats['att_pct']}%", "att. half")]
    x_cursor = card_w - MARGIN
    for value, label in reversed(stat_defs):
        w = max(draw.textlength(value, font=f_stat), draw.textlength(label, font=f_stat_label))
        x_cursor -= w
        draw.text((x_cursor, 30), value, font=f_stat, fill=(232, 232, 232, 255), anchor=None)
        draw.text((x_cursor, 74), label, font=f_stat_label, fill=(255, 255, 255, 64))
        x_cursor -= 40

    # Markings drawn AFTER compositing the heat layer, not before — matches
    # the app's own z-order (canvas heatmap z-[2], SVG pitch markings
    # z-[3], i.e. markings on top). Drawing them first would mean a hot
    # zone fully paints over any line underneath it.
    pitch = _render_pitch_background()
    heat = Image.fromarray(_paint_heatmap_layer(open_play), mode="RGBA")
    pitch = Image.alpha_composite(pitch, heat)
    _draw_pitch_markings(pitch)
    card.paste(pitch, (MARGIN, HEADER_H), pitch)

    legend_y = HEADER_H + CANVAS_H + 50
    draw.text((MARGIN, legend_y - 6), "Low", font=f_small, fill=(255, 255, 255, 77))
    bar_x0 = MARGIN + 70
    bar_w = 260
    for i in range(bar_w):
        t = i / bar_w
        colour = tuple(int(v) for v in _HEAT_LUT[int(t * (len(_HEAT_LUT) - 1))])
        draw.line([(bar_x0 + i, legend_y), (bar_x0 + i, legend_y + 20)], fill=colour[:3] + (255,))
    draw.text((bar_x0 + bar_w + 14, legend_y - 6), "High", font=f_small, fill=(255, 255, 255, 77))

    draw.text((card_w - MARGIN - draw.textlength("flickstat.com", font=f_small), legend_y - 6),
               "flickstat.com", font=f_small, fill=(255, 255, 255, 89))

    return card.convert("RGB")
