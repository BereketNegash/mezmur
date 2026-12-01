import { redirect } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";

export default async function ChurchIndex({ params }: PageProps<"/[locale]/church/[slug]">) {
  const { locale, slug } = await params;
  redirect({ href: `/church/${slug}/members`, locale: locale as AppLocale });
}
