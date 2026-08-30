"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { label: "Home", href: "/" },
  { label: "Survivors", href: "/worldcup/bracket" },
  { label: "World Cup", href: "/worldcup" },
  { label: "Leagues", href: "/leagues" },
  { label: "Search", href: "/search" },
];

export function DesktopNavLinks() {
  const pathname = usePathname();

  return (
    <>
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/"
            : pathname.startsWith(item.href);

        return (
          <Link
            key={item.label}
            href={item.href}
            data-cursor="wrap"
            className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
              isActive
                ? "text-accent bg-accent/[0.08]"
                : "text-text-secondary hover:text-text-primary hover:bg-text-primary/[0.04]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
