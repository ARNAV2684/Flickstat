import Link from "next/link";

export function Header() {
  return (
    <header className="sticky top-0 z-50 flex items-center justify-between h-[var(--spacing-header)] px-4 bg-bg-primary/80 backdrop-blur-md border-b border-bg-elevated">
      <Link href="/" className="flex items-center gap-1.5">
        <span className="text-accent font-black text-base tracking-tight">
          flick
        </span>
        <span className="text-text-primary font-black text-base tracking-tight -ml-1.5">
          stat
        </span>
      </Link>

      <Link
        href="/search"
        className="flex items-center justify-center w-9 h-9 rounded-full hover:bg-bg-elevated transition-colors"
        aria-label="Search players"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-text-secondary"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </Link>
    </header>
  );
}
