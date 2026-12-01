"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function ChurchTabs({
  slug,
  labels,
}: {
  slug: string;
  labels: { label: string; members: string; settings: string };
}) {
  const pathname = usePathname();
  const tabs = [
    { href: `/church/${slug}/members`, label: labels.members },
    { href: `/church/${slug}/settings`, label: labels.settings },
  ];
  return (
    <nav aria-label={labels.label}>
      <ul className="inline-flex gap-1 rounded-lg border border-border bg-surface-sunken p-1">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={pathname === tab.href ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-text-secondary hover:text-text-primary",
                pathname === tab.href && "bg-surface-elevated text-text-primary shadow-sm",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
