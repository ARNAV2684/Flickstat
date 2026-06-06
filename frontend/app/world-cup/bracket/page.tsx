import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Knockout Bracket — World Cup 2026 | FlickStat",
  description:
    "The full 2026 FIFA World Cup knockout bracket: Round of 32 through the final at MetLife Stadium.",
};

export default function WcBracketPage() {
  return (
    <div className="px-4 md:px-8 py-10">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white"
        >
          ← World Cup
        </Link>
        <h1 className="mt-6 text-3xl font-black text-white">Knockout Bracket</h1>
        <p className="mt-3 text-sm text-white/50">
          The full Round of 32 → Final bracket is coming next.
        </p>
      </div>
    </div>
  );
}
