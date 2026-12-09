"use client";
import React, { useRef, useEffect, useId, useLayoutEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Font size of the text in SVG user units. Only its ratio to the stroke matters. */
const FONT_SIZE = 72;
/** Room around the ink so the outline is never clipped. */
const PAD = 2;

type Box = { left: number; ascent: number; w: number; h: number };

/**
 * Outlined text that fills its container's width exactly, with an orange
 * outline that lights up around the cursor.
 *
 * The viewBox hugs the text's ink, measured with canvas once the font has
 * loaded, so the text spans the full width with no blank band above or below
 * it. The outline is `strokePx` screen pixels thick at every width: a stroke
 * that scales with the SVG goes sub-pixel on phones and renders jagged.
 */
export const TextHoverEffect = ({
  text,
  duration,
  className,
  fontClassName = "font-(family-name:--font-outfit) font-medium",
  strokePx = 1.5,
}: {
  text: string;
  duration?: number;
  automatic?: boolean;
  className?: string;
  /** Font family/weight classes for the text. Prefer a static (single-weight)
   *  font: variable fonts keep overlapping contours, which show as stray lines
   *  inside letters once the text is drawn as an outline. */
  fontClassName?: string;
  strokePx?: number;
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const textRef = useRef<SVGTextElement>(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);
  const [maskPosition, setMaskPosition] = useState({ cx: "50%", cy: "50%" });
  const [box, setBox] = useState<Box | null>(null);
  const [pxPerUnit, setPxPerUnit] = useState(1);
  const reduceMotion = useReducedMotion();
  // Unique per instance: SVG ids are document-global, so two copies of this
  // component would otherwise point at each other's gradients and masks.
  const uid = useId();
  const gradientId = `${uid}-gradient`;
  const revealId = `${uid}-reveal`;
  const maskId = `${uid}-mask`;
  const knockoutId = `${uid}-knockout`;

  // Measure the text's ink box, again once its web font has loaded.
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    let cancelled = false;
    const cs = getComputedStyle(el);
    const font = `${cs.fontWeight} ${FONT_SIZE}px ${cs.fontFamily}`;
    const measure = () => {
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx || cancelled) return;
      ctx.font = font;
      const m = ctx.measureText(text);
      setBox({
        left: m.actualBoundingBoxLeft,
        ascent: m.actualBoundingBoxAscent,
        w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight + PAD * 2,
        h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + PAD * 2,
      });
    };
    measure();
    document.fonts.load(font, text).then(measure, () => {});
    return () => {
      cancelled = true;
    };
  }, [text]);

  // Keep the stroke a fixed number of screen pixels as the SVG resizes. A
  // layout effect, so the first paint never shows the unscaled (thick) stroke.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !box) return;
    const update = () => {
      const width = svg.getBoundingClientRect().width;
      if (width > 0) setPxPerUnit(width / box.w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(svg);
    return () => ro.disconnect();
  }, [box]);

  useEffect(() => {
    if (svgRef.current && cursor.x !== null && cursor.y !== null) {
      const svgRect = svgRef.current.getBoundingClientRect();
      const cxPercentage = ((cursor.x - svgRect.left) / svgRect.width) * 100;
      const cyPercentage = ((cursor.y - svgRect.top) / svgRect.height) * 100;
      setMaskPosition({
        cx: `${cxPercentage}%`,
        cy: `${cyPercentage}%`,
      });
    }
  }, [cursor]);

  // Until measured, a rough guess at the shape keeps the layout from jumping.
  const w = box?.w ?? 320;
  const h = box?.h ?? 58;
  const textProps = {
    x: PAD + (box?.left ?? 0),
    y: PAD + (box?.ascent ?? 54),
    fontSize: FONT_SIZE,
    // Doubled because the knockout mask below hides the inner half.
    strokeWidth: (strokePx * 2) / pxPerUnit,
  } as const;
  const textClass = `fill-transparent ${fontClassName}`;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${w} ${h}`}
      xmlns="http://www.w3.org/2000/svg"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onMouseMove={(e) => setCursor({ x: e.clientX, y: e.clientY })}
      className={`block h-auto w-full select-none transition-opacity duration-500 ${box ? "opacity-100" : "opacity-0"} ${className ?? ""}`}
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse">
          {hovered && (
            <>
              <stop offset="0%" className="[stop-color:var(--color-orange-400)]" />
              <stop offset="50%" className="[stop-color:var(--color-orange-600)]" />
              <stop offset="100%" className="[stop-color:var(--color-orange-400)]" />
            </>
          )}
        </linearGradient>

        <motion.radialGradient
          id={revealId}
          gradientUnits="userSpaceOnUse"
          r="20%"
          initial={{ cx: "50%", cy: "50%" }}
          animate={maskPosition}
          transition={{ duration: duration ?? 0, ease: "easeOut" }}
        >
          <stop offset="0%" stopColor="white" />
          <stop offset="100%" stopColor="black" />
        </motion.radialGradient>
        {/* Hides everything inside the letters, leaving only the outer half
            of each outline. Fonts build some letters ("k", "a") from
            overlapping shapes, and stroking those draws stray lines inside
            the letter; this keeps just the silhouette's edge. */}
        <mask id={knockoutId} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
          <rect x="0" y="0" width={w} height={h} fill="white" />
          <text x={textProps.x} y={textProps.y} fontSize={FONT_SIZE} fill="black" className={fontClassName}>
            {text}
          </text>
        </mask>
        <mask id={maskId}>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill={`url(#${revealId})`}
          />
        </mask>
      </defs>
      <g mask={`url(#${knockoutId})`}>
        <text
          ref={textRef}
          {...textProps}
          className={`${textClass} stroke-greys-600 transition-opacity duration-300`}
          style={{ opacity: hovered ? 0.7 : 0 }}
        >
          {text}
        </text>
        {/* Draws the outline in once, when the footer first scrolls into view. */}
        <motion.text
          {...textProps}
          className={`${textClass} stroke-greys-700`}
          initial={
            reduceMotion ? false : { strokeDashoffset: 1000, strokeDasharray: 1000 }
          }
          whileInView={{
            strokeDashoffset: 0,
            strokeDasharray: 1000,
          }}
          viewport={{ once: true }}
          transition={{
            duration: 4,
            ease: "easeInOut",
          }}
        >
          {text}
        </motion.text>
        <text
          {...textProps}
          stroke={`url(#${gradientId})`}
          mask={`url(#${maskId})`}
          className={textClass}
        >
          {text}
        </text>
      </g>
    </svg>
  );
};
