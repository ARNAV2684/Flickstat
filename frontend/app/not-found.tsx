import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 md:px-8 py-20 text-center">
      <p className="text-orange-500 text-5xl font-bold mb-4">404</p>
      <h1 className="text-text-primary text-lg font-semibold mb-2">
        Page not found
      </h1>
      <p className="text-text-muted text-sm mb-8">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link
        href="/"
        className="inline-block bg-orange-50 dark:bg-orange-500/10 text-orange-500 text-sm font-medium px-6 py-2.5 rounded-[var(--radius-pill)] hover:bg-orange-100 dark:hover:bg-orange-500/20 transition-colors"
      >
        Back to Home
      </Link>
    </div>
  );
}
