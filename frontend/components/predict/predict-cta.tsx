import Link from "next/link";
import { getMatchWindow } from "@/lib/queries/predictions";
import { earlyOpen } from "@/types/prediction";

/**
 * "Predict this match" button for the WC match page. Renders only while
 * predictions are open (before kickoff). Reads cookies via getMatchWindow,
 * so the caller must wrap it in <Suspense>.
 */
export async function PredictCta({ matchNo }: { matchNo: number }) {
  const window = await getMatchWindow(matchNo);
  if (!window || !earlyOpen(window)) return null;

  return (
    <Link
      href={`/worldcup/match/${matchNo}/predict`}
      className="flex items-center justify-center gap-2 rounded-[var(--radius-card)] border border-amber-400/30 bg-amber-400/[0.06] px-4 py-3 text-[14px] font-semibold text-amber-200 transition hover:bg-amber-400/[0.12]"
    >
      <span aria-hidden>▶</span> Predict this match
    </Link>
  );
}
