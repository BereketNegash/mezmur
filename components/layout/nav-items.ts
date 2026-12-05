import {
  BookOpenTextIcon,
  BuildingIcon,
  CalendarDaysIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  MonitorPlayIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  labelKey: "dashboard" | "library" | "settings" | "studio" | "services" | "verses" | "church";
  /** Routes outside /[locale] (plain link, no locale prefix). */
  unlocalized?: boolean;
  icon: LucideIcon;
  /** Other paths that should highlight this item. */
  also?: string[];
}

/**
 * Only destinations that exist. The Church item appears only while a church workspace is
 * active (a personal workspace has no members or settings to manage).
 */
export function navItems(activeChurchSlug: string | null): NavItem[] {
  return [
    { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboardIcon },
    { href: "/library", labelKey: "library", icon: LibraryIcon, also: ["/songs"] },
    { href: "/services", labelKey: "services", icon: CalendarDaysIcon },
    { href: "/verses", labelKey: "verses", icon: BookOpenTextIcon },
    { href: "/studio/quick", labelKey: "studio", icon: MonitorPlayIcon, unlocalized: true },
    ...(activeChurchSlug
      ? [
          {
            href: `/church/${activeChurchSlug}/members`,
            labelKey: "church" as const,
            icon: BuildingIcon,
            also: [`/church/${activeChurchSlug}`],
          },
        ]
      : []),
    { href: "/settings", labelKey: "settings", icon: SettingsIcon },
  ];
}
