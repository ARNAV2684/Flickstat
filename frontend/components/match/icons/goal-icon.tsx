/**
 * Football glyph for goal events. Inline (not /public + <img>) so it inherits
 * `currentColor` — the caller sets the colour via a text-* class, which is how
 * an own goal becomes the same ball in red. 24×24 viewBox, stroke-based.
 */
export function GoalIcon({
  size = 16,
  className,
  label = "Goal",
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={label}
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8.4l3.42 2.49-1.31 4.02H9.89l-1.31-4.02z" fill="currentColor" />
      <path d="M12 8.4V3M15.42 10.89l5.14-1.67M14.11 14.91l3.18 4.37M9.89 14.91l-3.18 4.37M8.58 10.89L3.44 9.22" />
    </svg>
  );
}
