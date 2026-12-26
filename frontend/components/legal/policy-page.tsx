import { POLICIES_UPDATED_LABEL } from "@/lib/policies";

/** Shared layout for /privacy and /terms. */
export function PolicyPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 md:px-8 py-8">
      <h1 className="text-title-medium text-text-primary mb-1">{title}</h1>
      <p className="text-eyebrow text-text-muted mb-8">
        Last updated: {POLICIES_UPDATED_LABEL}
      </p>
      {children}
    </div>
  );
}

export function PolicySection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="text-text-primary text-label-medium mb-2">{title}</h2>
      <div className="text-text-muted text-body-small space-y-2">{children}</div>
    </section>
  );
}

export function PolicyEmail() {
  return (
    <a
      href="mailto:flickstat@gmail.com"
      className="text-orange-500 hover:underline"
    >
      flickstat@gmail.com
    </a>
  );
}
