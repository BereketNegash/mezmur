import { z } from "zod";

import { routing } from "@/i18n/routing";

import { displayNameSchema } from "./auth";

export const localeSchema = z.enum(routing.locales);

export const profileSchema = z.object({
  displayName: displayNameSchema,
  preferredLocale: localeSchema,
});

export type ProfileInput = z.infer<typeof profileSchema>;
