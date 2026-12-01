"use client";

import { useLocale, useTranslations } from "next-intl";

import { useActionForm, useDynamicMessage } from "@/components/forms/use-action-form";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/states";
import { HiddenField } from "@/components/ui/input";
import { updatePasswordAction } from "@/lib/auth/actions";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { idleState } from "@/lib/validation/form-state";

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const msg = useDynamicMessage();
  const { state, pending, form, formRef, formAction, onSubmit, fieldError } = useActionForm({
    schema: resetPasswordSchema,
    action: updatePasswordAction,
    initialState: idleState,
    defaultValues: { password: "", confirmPassword: "" },
  });
  const v = (key: string | undefined) => (key ? msg(`auth.validation.${key}`) : undefined);

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="grid gap-4">
      <HiddenField name="locale" value={locale} />
      {state.message ? <Alert>{msg(state.message)}</Alert> : null}
      <FormField
        id="password"
        label={t("reset.newPassword")}
        hint={t("register.passwordHint")}
        error={v(fieldError("password"))}
      >
        {(aria) => (
          <PasswordInput {...aria} autoComplete="new-password" {...form.register("password")} />
        )}
      </FormField>
      <FormField
        id="confirmPassword"
        label={t("reset.confirmPassword")}
        error={v(fieldError("confirmPassword"))}
      >
        {(aria) => (
          <PasswordInput
            {...aria}
            autoComplete="new-password"
            {...form.register("confirmPassword")}
          />
        )}
      </FormField>
      <Button type="submit" size="lg" loading={pending}>
        {t("reset.submit")}
      </Button>
    </form>
  );
}
