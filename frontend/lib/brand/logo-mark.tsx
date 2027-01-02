/**
 * The FlickStat mark ("Angled Pitch") as vector code, for the places the PNGs
 * in `public/` can't serve: the link-preview cards, which Satori draws, and
 * the watermark on saved images.
 *
 * The header, login and app icons use the PNG files instead. Both are drawn
 * from the same master, `logo-exploration/round-13/01N-angled-pitch-coral-eye-
 * two-colour.svg`, so a change to the mark has to be made in both.
 *
 * THE COLOURS ARE HEX ATTRIBUTES ON PURPOSE. Satori can't read classes or CSS
 * variables, and html-to-image copies an <svg> without resolving its classes,
 * so a `fill-*` class comes out black in the saved image. Cream on coral is the
 * dark-ground version, which is right for both: every card and every export is
 * drawn on a dark ground, whatever the reader's theme.
 */

/** The eye and the lower half of the pitch. Always coral. */
const EYE_PATH =
  "M22.36 150.45A114.74 114.74 0 0 1 233.64 105.55A114.74 114.74 0 0 1 22.36 150.45ZM43.89 145.88A94.72 94.72 0 0 1 212.11 110.12A94.72 94.72 0 0 1 43.89 145.88ZM165.48 127.72L152.5 161.47L97.65 173.13L96.13 167.76Z";
/** The upper half of the pitch. Cream. */
const PITCH_PATH = "M131.12 86.12L173.18 107.69L171.19 112.88L93.31 157.84L84.44 126.56Z";

/** Cropped to the artwork, so `width` is the width you see. */
const VIEW_WIDTH = 212;
const VIEW_HEIGHT = 155;

/** `width` is in px; the height follows from the artwork. */
export function LogoMark({ width }: { width: number }) {
  return (
    <svg
      width={width}
      height={Math.round((width * VIEW_HEIGHT) / VIEW_WIDTH)}
      viewBox={`22 50.5 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      aria-hidden="true"
    >
      <path d={EYE_PATH} fillRule="evenodd" fill="#FF4F38" />
      <path d={PITCH_PATH} fill="#F7EBDF" />
    </svg>
  );
}
