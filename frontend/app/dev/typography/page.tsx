import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Specimen for the typography presets in app/globals.css ("FLICKSTAT
 * TYPOGRAPHY SYSTEM"): every preset at its real size, the awkward strings
 * (accents, long names, signed and minute figures), and the override and cn()
 * combinations the presets must survive. Resize across 768px to see the
 * desktop step.
 *
 * DEV-ONLY, ENFORCED: `NODE_ENV` is a build-time constant, so the production
 * build renders a 404 — the same mechanism as ../overlay-harness. Delete this
 * directory once the presets are adopted and the real pages are the better
 * specimen.
 */
export const metadata: Metadata = {
  title: "Typography specimen (dev)",
  robots: { index: false, follow: false },
};

const PRESETS = [
  { cls: "text-h1", spec: "24/30 → md 32/36 · 700 · −0.035em", sample: "Trent Alexander-Arnold" },
  { cls: "text-title-large", spec: "20/26 → md 24/30 · 700 · −0.03em", sample: "Brighton & Hove Albion" },
  { cls: "text-title-medium", spec: "18/24 → md 20/26 · 700 · −0.025em", sample: "Shot map · Martin Ødegaard" },
  { cls: "text-title-small", spec: "16/22 → md 18/24 · 700 · −0.02em", sample: "Bruno Guimarães" },
  { cls: "text-title-xs", spec: "16/22 · 600 · −0.015em", sample: "Nottingham Forest" },
  { cls: "text-body-large", spec: "16/24 · 400 · 0", sample: "Emiliano Martínez kept a clean sheet in 11 of his 34 starts, saving 78.2% of the shots on target he faced." },
  { cls: "text-body-medium", spec: "14/20 · 400 · 0", sample: "Attacking Midfielder · Norway · 27 yrs · 178 cm" },
  { cls: "text-body-small", spec: "12/18 · 400 · 0", sample: "Arsenal · Non-penalty xG per 90, last 365 days" },
  { cls: "text-label-medium", spec: "14/20 · 600 · −0.01em", sample: "Trent Alexander-Arnold" },
  { cls: "text-label-small", spec: "12/16 · 600 · 0", sample: "Possession · Shots on target" },
  { cls: "text-stat-hero", spec: "40/40 → md 56/56 · 700 · −0.05em · tnum", sample: "3–1" },
  { cls: "text-stat-large", spec: "26/30 → md 32/36 · 700 · −0.04em · tnum", sample: "1,098" },
  { cls: "text-stat-medium", spec: "22/26 → md 24/28 · 700 · −0.03em · tnum", sample: "12.48" },
  { cls: "text-stat-small", spec: "16/20 · 600 · −0.015em · tnum", sample: "98.7%" },
  { cls: "text-stat-xs", spec: "12/16 · 500 · 0 · tnum", sample: "90+6'" },
  { cls: "text-eyebrow", spec: "10/14 · 600 · 0.12em · uppercase", sample: "This week's top performers" },
] as const;

const NAMES = [
  "Trent Alexander-Arnold",
  "Martin Ødegaard",
  "Bruno Guimarães",
  "Emiliano Martínez",
  "Nottingham Forest",
  "Brighton & Hove Albion",
  // Outside Latin-1: these glyphs come from each face's latin-ext file, which
  // is not preloaded (subsets: ["latin"]) but must still render in the face.
  "Luka Modrić",
  "Wojciech Szczęsny",
  "Benjamin Šeško",
];

const FIGURES = ["98.7%", "0.08", "12.48", "+42", "90+6'", "1,098"];

/** Each override case renders its classes exactly as written, in that order. */
const OVERRIDES = [
  { id: "stat-xs+bold", cls: "text-stat-xs font-bold", sample: "86" },
  { id: "bold+label-medium", cls: "font-bold text-label-medium", sample: "Erling Haaland" },
  { id: "body-medium+tracking-tight", cls: "text-body-medium tracking-tight", sample: "Supporting description" },
  { id: "eyebrow+normal-case", cls: "text-eyebrow normal-case", sample: "Expected goals" },
  { id: "stat-small+font-sans", cls: "text-stat-small font-sans", sample: "41.6%" },
  { id: "label-small+leading-none", cls: "leading-none text-label-small", sample: "Filter" },
  { id: "title-small→md:title-large", cls: "text-title-small md:text-title-large", sample: "Responsive swap" },
];

const CN_CASES = [
  { id: "cn-h1+orange", cls: cn("text-h1", "text-orange-500"), sample: "Martin Ødegaard" },
  { id: "cn-stat-medium+win", cls: cn("text-stat-medium", "text-result-win"), sample: "12.48" },
  { id: "cn-eyebrow+muted", cls: cn("text-eyebrow", "text-text-muted"), sample: "Key numbers" },
  { id: "cn-title-small+title-large", cls: cn("text-title-small", "text-title-large"), sample: "Later preset wins" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-greys-500/25 pt-6">
      <h2 className="text-eyebrow text-text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Meta({ children }: { children: React.ReactNode }) {
  return <p className="text-stat-xs text-text-muted">{children}</p>;
}

export default function TypographySpecimenPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-2">
        <p className="text-eyebrow text-text-muted">Dev · typography specimen</p>
        <h1 className="text-h1">FlickStat typography system</h1>
        <p className="text-body-medium text-text-secondary">
          Sixteen presets from app/globals.css. Display: Space Grotesk. Body: DM Sans. Data: Geist Mono.
        </p>
      </header>

      <Section title="The scale">
        <div className="flex flex-col gap-6">
          {PRESETS.map((p) => (
            <div key={p.cls} className="grid gap-1 md:grid-cols-[14rem_1fr] md:gap-6">
              <div className="flex flex-col">
                <span className="text-label-small">{p.cls}</span>
                <Meta>{p.spec}</Meta>
              </div>
              <p data-preset={p.cls} className={p.cls}>
                {p.sample}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Names and accents">
        <div className="flex flex-col gap-3">
          {NAMES.map((n) => (
            <div key={n} className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <span data-name={`h1:${n}`} className="text-h1">{n}</span>
              <span className="text-title-small">{n}</span>
              <span data-name={`label:${n}`} className="text-label-medium">{n}</span>
              <span className="text-body-small text-text-secondary">{n}</span>
              <span data-name={`eyebrow:${n}`} className="text-eyebrow">{n}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Figures (tabular numerals line up)">
        <div className="grid grid-cols-3 gap-6">
          {(["text-stat-medium", "text-stat-small", "text-stat-xs"] as const).map((cls) => (
            <div key={cls} className="flex flex-col items-end">
              <Meta>{cls}</Meta>
              {FIGURES.map((f) => (
                <span key={f} className={cls}>
                  {f}
                </span>
              ))}
              <span data-tnum-probe={cls} className={cls}>
                111.11
              </span>
              <span data-tnum-probe={cls} className={cls}>
                000.00
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Overrides — single utilities win in either order">
        <div className="flex flex-col gap-3">
          {OVERRIDES.map((o) => (
            <div key={o.id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <span data-case={o.id} className={o.cls}>
                {o.sample}
              </span>
              <Meta>className=&quot;{o.cls}&quot;</Meta>
            </div>
          ))}
        </div>
      </Section>

      <Section title="cn() — colour beside a preset keeps both">
        <div className="flex flex-col gap-3">
          {CN_CASES.map((c) => (
            <div key={c.id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <span data-case={c.id} className={c.cls}>
                {c.sample}
              </span>
              <Meta>→ &quot;{c.cls}&quot;</Meta>
            </div>
          ))}
        </div>
      </Section>

      <Section title="In context">
        <div className="grid gap-6 md:grid-cols-2">
          {/* Player profile */}
          <div className="flex flex-col gap-1">
            <p className="text-eyebrow text-text-muted">Arsenal</p>
            <h3 className="text-h1">Martin Ødegaard</h3>
            <p className="text-body-medium text-text-secondary">Attacking Midfielder</p>
            <p className="text-body-small text-text-muted">Norway · 27 yrs · 178 cm</p>
          </div>

          {/* Stat card */}
          <div className="flex flex-col gap-1">
            <p className="text-eyebrow text-text-muted">Expected goals</p>
            <p className="text-stat-medium">12.48</p>
            <p className="text-body-small text-text-muted">0.68 per 90</p>
          </div>

          {/* Grade leader row */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-label-medium">Erling Haaland</p>
              <p className="text-body-small text-text-muted">Manchester City · Non-penalty xG</p>
            </div>
            <span className="text-stat-small text-result-win">96</span>
          </div>

          {/* Standings row */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-label-medium">Brighton &amp; Hove Albion</span>
            <span className="flex gap-4">
              <span className="text-stat-xs">38</span>
              <span className="text-stat-xs">+42</span>
              <span className="text-stat-xs font-bold">86</span>
            </span>
          </div>

          {/* Match header */}
          <div className="flex flex-col gap-2 md:col-span-2">
            <p className="text-eyebrow text-text-muted">Premier League</p>
            <div className="flex items-center justify-between gap-4">
              <span className="text-title-large">Nottingham Forest</span>
              <span className="text-stat-hero">3–1</span>
              <span className="text-title-large">Chelsea</span>
            </div>
          </div>

          {/* Match stat comparison */}
          <div className="flex items-center justify-between gap-4 md:col-span-2">
            <span className="text-stat-small">58.4%</span>
            <span className="text-label-small text-text-secondary">Possession</span>
            <span className="text-stat-small">41.6%</span>
          </div>
        </div>
      </Section>
    </div>
  );
}
