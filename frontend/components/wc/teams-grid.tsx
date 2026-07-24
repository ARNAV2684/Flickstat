import { NationCard, type NationCardData } from "./nation-card";

/**
 * The 48-nation directory grid for `/worldcup/teams`. 2 columns on mobile,
 * scaling to 4 on large screens — keeps each tile wide enough for legible
 * country names (no cramped sub-12px text). Nations arrive pre-sorted A–Z
 * from the page.
 */
export function TeamsGrid({ nations }: { nations: NationCardData[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {nations.map((nation) => (
        <NationCard key={nation.normalized_name} nation={nation} />
      ))}
    </div>
  );
}
