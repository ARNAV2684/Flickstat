/** Small "won this match" tag beside the winner's name — plain, boundaryless
 *  green mono letter (no pill/box). Shared by the hub's Recent Results panel
 *  and the knockout bracket, so a match decided on penalties or extra time
 *  reads as clearly as a regulation win in both places, identically. */
export function WinBadge() {
  return (
    <span className="text-[10px] font-black text-green-400 font-mono leading-none shrink-0">
      W
    </span>
  );
}
