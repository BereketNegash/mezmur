"use client";

import { useLocale, useTranslations } from "next-intl";

import { useActionForm, useDynamicMessage } from "@/components/forms/use-action-form";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { signInAction } from "@/lib/auth/actions";
import { signInSchema } from "@/lib/validation/auth";
import { idleState } from "@/lib/validation/form-state";

export function LoginForm({ next, initialError }: { next?: string; initialError?: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const msg = useDynamicMessage();
  const { state, pending, form, formRef, formAction, onSubmit, fieldError } = useActionForm({
    schema: signInSchema,
    action: signInAction,
    initialState: idleState,
    defaultValues: { email: "", password: "" },
  });
  const formMessage = state.message ?? initialError;
  const v = (key: string | undefined) => (key ? msg(`auth.validation.${key}`) : undefined);

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {formMessage ? <Alert>{msg(formMessage)}</Alert> : null}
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
      <FormField id="password" label={t("password")} error={v(fieldError("password"))}>
        {(aria) => (
          <PasswordInput {...aria} autoComplete="current-password" {...form.register("password")} />
        )}
      </FormField>
      <div className="-mt-1 flex justify-end">
        <Link
          href="/forgot-password"
          className="text-sm text-accent-text underline-offset-4 hover:underline"
        >
          {t("login.forgot")}
        </Link>
      </div>
      <Button type="submit" size="lg" loading={pending}>
        {t("login.submit")}
      </Button>
    </form>
  );
}
