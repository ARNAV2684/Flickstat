"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DESKTOP_NAV, isNavItemActive } from "@/lib/constants/nav";

export function DesktopNavLinks() {
  const pathname = usePathname();

  return (
    <>
      {DESKTOP_NAV.map((item) => {
        const isActive = isNavItemActive(item.href, pathname);

        return (
          <Link
            key={item.label}
            href={item.href}
            data-cursor="wrap"
            className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
              isActive
                ? "text-orange-500 bg-orange-50 dark:bg-orange-500/[0.08]"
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
