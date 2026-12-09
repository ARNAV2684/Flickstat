"use client";
import React, { useRef, useId, useLayoutEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Font size of the text in SVG user units. Only its ratio to the stroke matters. */
const FONT_SIZE = 72;
/** Adjust the space between f and l here. Larger values move the l farther right. */
const FL_GAP_EM = 0.075;
/** Room around the ink so the outline is never clipped. */
const PAD = 2;

type Box = { x: number; y: number; w: number; h: number };

/**
 * Outlined text that fills its container's width exactly, with an orange
 * outline that lights up around the cursor.
 *
 * The viewBox hugs the text's ink, measured from the SVG once the font has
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
  // Separate the opening pair into shaping runs so Outfit cannot join it
  // into an fl ligature. Only this pair needs extra tracking.
  const separateFl = text.startsWith("fl");
  const pairGap = separateFl ? FONT_SIZE * FL_GAP_EM : 0;
  const svgRef = useRef<SVGSVGElement>(null);
  const textRef = useRef<SVGTextElement>(null);
  const outlineRef = useRef<SVGUseElement>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [pxPerUnit, setPxPerUnit] = useState(1);
  const reduceMotion = useReducedMotion();
  // Unique per instance: SVG ids are document-global, so two copies of this
  // component would otherwise point at each other's gradients and masks.
  const uid = useId();
  const wordId = `${uid}-word`;
  const knockoutId = `${uid}-knockout`;

  // Measure the text's ink box, again once its web font has loaded.
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    let cancelled = false;
    const cs = getComputedStyle(el);
    const font = `${cs.fontWeight} ${FONT_SIZE}px ${cs.fontFamily}`;
    const measure = () => {
      if (cancelled || !outlineRef.current) return;
      const ink = outlineRef.current.getBBox();
      if (!ink.width || !ink.height) return;
      setBox({ x: ink.x - PAD, y: ink.y - PAD, w: ink.width + 2 * PAD, h: ink.height + 2 * PAD });
    };
    measure();
    document.fonts.load(font, text).then(measure, () => {});
    return () => {
      cancelled = true;
    };
  }, [text, fontClassName, pairGap]);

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

  function trackPointer(event: React.PointerEvent<SVGSVGElement>) {
    if (event.pointerType === "touch") return;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    setCursor({ x: point.x, y: point.y });
  }
  // Until measured, a rough guess at the shape keeps the layout from jumping.
  const w = box?.w ?? 320;
  const h = box?.h ?? 58;
  const bounds = { x: box?.x ?? 0, y: box?.y ?? -54, width: w, height: h };
  const outline = { fill: "none", strokeWidth: (strokePx * 2) / pxPerUnit };

  return (
    <svg
      ref={svgRef}
      viewBox={`${bounds.x} ${bounds.y} ${w} ${h}`}
      role="img"
      aria-label={text}
      onPointerEnter={trackPointer}
      onPointerMove={trackPointer}
      onPointerLeave={() => setCursor(null)}
      onPointerCancel={() => setCursor(null)}
      className={`block h-auto w-full select-none transition-opacity duration-500 motion-reduce:transition-none ${box ? "opacity-100" : "opacity-0"} ${className ?? ""}`}
    >
      <defs>
        <text
          id={wordId}
          ref={textRef}
          x={0}
          y={0}
          style={separateFl ? { fontVariantLigatures: "none" } : undefined}
          fontSize={FONT_SIZE}
          className={fontClassName}
        >
          {separateFl ? (
            <><tspan>f</tspan><tspan dx={pairGap}>{text.slice(1)}</tspan></>
          ) : text}
        </text>
        <mask id={knockoutId} maskUnits="userSpaceOnUse" {...bounds}>
          <rect {...bounds} fill="white" />
          <use href={`#${wordId}`} fill="black" />
        </mask>
        {(["orange", "grey"] as const).map((layer) => {
          const orange = layer === "orange";
          const gradientId = `${uid}-${layer}-gradient`;
          const outside = orange ? "black" : "white";
          return (
            <React.Fragment key={layer}>
              <motion.radialGradient
                id={gradientId}
                gradientUnits="userSpaceOnUse"
                r={w * 0.14}
                initial={false}
                animate={{ cx: cursor?.x ?? 0, cy: cursor?.y ?? 0 }}
                transition={{ duration: reduceMotion ? 0 : duration ?? 0 }}
              >
                <stop offset="25%" stopColor={orange ? "white" : "black"} />
                <stop offset="100%" stopColor={outside} />
              </motion.radialGradient>
              <mask id={`${uid}-${layer}`} maskUnits="userSpaceOnUse" {...bounds}>
                <rect {...bounds} fill={cursor ? `url(#${gradientId})` : outside} />
              </mask>
            </React.Fragment>
          );
        })}
      </defs>
      <rect {...bounds} fill="transparent" pointerEvents="all" />
      <g mask={`url(#${knockoutId})`} pointerEvents="none">
        <use ref={outlineRef} href={`#${wordId}`} {...outline} className="stroke-orange-400" mask={`url(#${uid}-orange)`} />
        <motion.use
          href={`#${wordId}`}
          {...outline}
          className="stroke-greys-700"
          mask={`url(#${uid}-grey)`}
          initial={reduceMotion ? false : { strokeDashoffset: 1000, strokeDasharray: 1000 }}
          whileInView={{ strokeDashoffset: 0, strokeDasharray: 1000 }}
          viewport={{ once: true }}
          transition={{ duration: reduceMotion ? 0 : 4, ease: "easeInOut" }}
        />
      </g>
    </svg>
  );
};
