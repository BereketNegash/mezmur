"use client";

import { LanguagesIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "@/i18n/navigation";
import { isAppLocale, routing } from "@/i18n/routing";
import { setLocalePreferenceAction } from "@/lib/profile/actions";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const [pending, startTransition] = useTransition();

  const change = (next: string) => {
    if (!isAppLocale(next) || next === locale) return;
    startTransition(async () => {
      try {
        await setLocalePreferenceAction(next);
      } catch {
        // Saving the preference is best effort; the URL switch below still changes language.
      }
      // @ts-expect-error -- params always match the current pathname's dynamic segments.
      router.replace({ pathname, params }, { locale: next });
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon" : "sm"}
          aria-label={t("changeLanguage")}
          loading={pending}
          data-testid="language-switcher"
        >
          <LanguagesIcon aria-hidden />
          {compact ? null : <span>{t(`languages.${locale}`)}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup value={locale} onValueChange={change}>
          {routing.locales.map((l) => (
            <DropdownMenuRadioItem key={l} value={l} lang={l}>
              {t(`languages.${l}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
