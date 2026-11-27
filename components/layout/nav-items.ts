import { LayoutDashboardIcon, SettingsIcon, type LucideIcon } from "lucide-react";

/** Only destinations that exist. Add items here as each milestone ships its pages. */
export const NAV_ITEMS: {
  href: "/dashboard" | "/settings";
  labelKey: "dashboard" | "settings";
  icon: LucideIcon;
}[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboardIcon },
  { href: "/settings", labelKey: "settings", icon: SettingsIcon },
];
