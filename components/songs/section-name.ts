"use client";

import { useTranslations } from "next-intl";

import type { SectionType } from "@/lib/songs/sections";

/** "Verse 2" / "ቁጥር 2", "Chorus" / "አዝማች", or the custom label. */
export function useSectionName() {
  const t = useTranslations("sectionTypes");
  return (section: { type: SectionType; number: number | null; label?: string | null }) =>
    section.label?.trim() || `${t(section.type)}${section.number ? ` ${section.number}` : ""}`;
}
