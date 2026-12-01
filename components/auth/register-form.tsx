"use client";

import { useLocale, useTranslations } from "next-intl";

import { useActionForm, useDynamicMessage } from "@/components/forms/use-action-form";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { HiddenField, Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/states";
import { signUpAction } from "@/lib/auth/actions";
import { signUpSchema } from "@/lib/validation/auth";
import { idleState } from "@/lib/validation/form-state";

export function RegisterForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const msg = useDynamicMessage();
  const { state, pending, form, formRef, formAction, onSubmit, fieldError } = useActionForm({
    schema: signUpSchema,
    action: signUpAction,
    initialState: idleState,
    defaultValues: { displayName: "", email: "", password: "" },
  });
  const v = (key: string | undefined) => (key ? msg(`auth.validation.${key}`) : undefined);

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="grid gap-4">
      <HiddenField name="locale" value={locale} />
      {state.message ? <Alert>{msg(state.message)}</Alert> : null}
      <FormField
        id="displayName"
        label={t("register.displayName")}
        error={v(fieldError("displayName"))}
      >
        {(aria) => <Input {...aria} autoComplete="name" {...form.register("displayName")} />}
      </FormField>
      <FormField id="email" label={t("email")} error={v(fieldError("email"))}>
        {(aria) => (
          <Input
            {...aria}
            type="email"
            autoComplete="email"
            inputMode="email"
            {...form.register("email")}
          />
        )}
      </FormField>
      <FormField
        id="password"
        label={t("password")}
        hint={t("register.passwordHint")}
        error={v(fieldError("password"))}
      >
        {(aria) => (
          <PasswordInput {...aria} autoComplete="new-password" {...form.register("password")} />
        )}
      </FormField>
      <Button type="submit" size="lg" loading={pending}>
        {t("register.submit")}
      </Button>
    </form>
  );
}
