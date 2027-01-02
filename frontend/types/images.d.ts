/**
 * Types for image imports (`import logo from "@/public/logo.png"`).
 *
 * Next puts this same line in `next-env.d.ts`, but that file is gitignored and
 * only written by `next dev` / `next build`. CI type-checks before it builds,
 * so without this file a clean checkout can't resolve an imported image.
 */
/// <reference types="next/image-types/global" />
