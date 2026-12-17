import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/* The typography presets (app/globals.css, "FLICKSTAT TYPOGRAPHY SYSTEM").
   They are `@utility` classes, not `--text-*` theme variables, so
   tailwind-merge cannot see them, and it files any `text-*` it does not
   recognise under text COLOUR. Left alone, `cn("text-h1", "text-white")`
   silently drops `text-h1`. Registered on the `text` (font-size) scale they
   merge like `text-sm`: a colour leaves them alone, and a later preset or font
   size replaces an earlier one. Keep this list in step with globals.css. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        "h1",
        "title-large",
        "title-medium",
        "title-small",
        "title-xs",
        "body-large",
        "body-medium",
        "body-small",
        "label-medium",
        "label-small",
        "stat-hero",
        "stat-large",
        "stat-medium",
        "stat-small",
        "stat-xs",
        "eyebrow",
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function deslugify(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
