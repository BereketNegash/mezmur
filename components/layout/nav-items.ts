import { LayoutDashboardIcon, LibraryIcon, SettingsIcon, type LucideIcon } from "lucide-react";

/** Only destinations that exist. Add items here as each milestone ships its pages. */
export const NAV_ITEMS: {
  href: "/dashboard" | "/library" | "/settings";
  labelKey: "dashboard" | "library" | "settings";
  icon: LucideIcon;
  /** Other paths that should highlight this item. */
  also?: string[];
}[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboardIcon },
  { href: "/library", labelKey: "library", icon: LibraryIcon, also: ["/songs"] },
  { href: "/settings", labelKey: "settings", icon: SettingsIcon },
];
