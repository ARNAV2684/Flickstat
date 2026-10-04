/**
 * Home / away marker for match filter chips (pass map, shot map) — replaces
 * the "(H)" / "(A)" text suffix with /icons/home.svg and /icons/away.svg.
 * House rule: 16×16 in filter chips (see frontend/AGENTS.md).
 *
 * Loaded as <img> from /public rather than inlined, so those two files stay
 * the single source of the artwork. The trade-off is colour: an <img> can't
 * inherit `currentColor`, and both files hard-code `fill="#e3e3e3"`.
 *   - Theme: that grey is near-invisible on the light theme's chips, so the
 *     icon is inverted (→ ~#1c1c1c) by default and un-inverted under `.dark`.
 *   - State: active/inactive is carried by opacity, tracking the label beside
 *     it (full ink when active, ~60% when not).
 *
 * Same-origin, so html-to-image serialises it into the shared PNG without the
 * crossOrigin dance the opponent crests need.
 */
export function VenueIcon({
  venue,
  on,
  size,
}: {
  venue: "H" | "A";
  on: boolean;
  size: number;
}) {
  const label = venue === "H" ? "Home" : "Away";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={venue === "H" ? "/icons/home.svg" : "/icons/away.svg"}
      alt={label}
      title={label}
      width={size}
      height={size}
      className="shrink-0 invert dark:invert-0 transition-opacity duration-[250ms]"
      style={{ width: size, height: size, opacity: on ? 0.9 : 0.45 }}
    />
  );
}
