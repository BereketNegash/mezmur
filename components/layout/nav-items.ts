import {
  LayoutDashboardIcon,
  LibraryIcon,
  MonitorPlayIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";

/** Only destinations that exist. Add items here as each milestone ships its pages. */
export const NAV_ITEMS: {
  href: "/dashboard" | "/library" | "/settings" | "/studio/quick";
  labelKey: "dashboard" | "library" | "settings" | "studio";
  /** Routes outside /[locale] (plain link, no locale prefix). */
  unlocalized?: boolean;
  icon: LucideIcon;
  /** Other paths that should highlight this item. */
  also?: string[];
}[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboardIcon },
  { href: "/library", labelKey: "library", icon: LibraryIcon, also: ["/songs"] },
  { href: "/studio/quick", labelKey: "studio", icon: MonitorPlayIcon, unlocalized: true },
  { href: "/settings", labelKey: "settings", icon: SettingsIcon },
];
