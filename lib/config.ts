/**
 * Product-level configuration. The product name is a working name, so it lives here
 * and nowhere else (Spec §1). Translated taglines live in messages/*.json.
 */
export const siteConfig = {
  name: "Mezmur",
  nameAm: "መዝሙር",
  defaultLocale: "am",
  supportEmail: "support@example.com",
} as const;

export type SiteConfig = typeof siteConfig;
