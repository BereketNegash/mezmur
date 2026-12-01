"use client";

import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller } from "react-hook-form";

import { useActionForm, useDynamicMessage } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { HiddenField, Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { updateProfileAction } from "@/lib/profile/actions";
import { idleState, type FormState } from "@/lib/validation/form-state";
import { profileSchema } from "@/lib/validation/profile";

export function ProfileForm({
  displayName,
  email,
  preferredLocale,
}: {
  displayName: string;
  email: string;
  preferredLocale: AppLocale;
}) {
  const t = useTranslations();
  const msg = useDynamicMessage();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const { state, pending, form, formRef, formAction, onSubmit, fieldError } = useActionForm({
    schema: profileSchema,
    action: updateProfileAction,
    initialState: idleState as FormState & { locale?: AppLocale },
    defaultValues: { displayName, preferredLocale },
  });

  useEffect(() => {
    if (state.status !== "success") return;
    toast.success(t("settings.profileSaved"));
    if (state.locale && state.locale !== params.locale) {
      // @ts-expect-error -- params always match the current pathname's dynamic segments.
      router.replace({ pathname, params }, { locale: state.locale });
    }
  }, [state, params, pathname, router, t]);

  const nameError = fieldError("displayName");

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="grid max-w-lg gap-5"
    >
      {state.status === "error" && state.message ? <Alert>{msg(state.message)}</Alert> : null}
      <FormField
        id="displayName"
        label={t("settings.displayName")}
        error={nameError ? msg(`auth.validation.${nameError}`) : undefined}
      >
        {(aria) => <Input {...aria} autoComplete="name" {...form.register("displayName")} />}
      </FormField>
      <FormField id="email" label={t("settings.email")}>
        {(aria) => <Input {...aria} value={email} readOnly disabled />}
      </FormField>
      <FormField
        id="preferredLocale"
        label={t("settings.preferredLanguage")}
        hint={t("settings.languageDescription")}
      >
        {(aria) => (
          <Controller
            control={form.control}
            name="preferredLocale"
            render={({ field }) => (
              <>
                <HiddenField name="preferredLocale" value={field.value} />
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger {...aria} data-testid="preferred-locale">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {routing.locales.map((l) => (
                      <SelectItem key={l} value={l} lang={l}>
                        {t(`common.languages.${l}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}
          />
        )}
      </FormField>
      <div>
        <Button type="submit" loading={pending}>
          {pending ? t("common.saving") : t("common.save")}
        </Button>
      </div>
    </form>
  );
}
