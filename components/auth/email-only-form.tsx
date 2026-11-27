"use client";

import { useLocale, useTranslations } from "next-intl";

import { useActionForm, useDynamicMessage } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/states";
import { forgotPasswordAction, resendVerificationAction } from "@/lib/auth/actions";
import { emailOnlySchema } from "@/lib/validation/auth";
import { idleState } from "@/lib/validation/form-state";

const ACTIONS = { forgot: forgotPasswordAction, resend: resendVerificationAction } as const;

/** Email-only form used for "forgot password" and "resend verification email". */
export function EmailOnlyForm({
  kind,
  submitLabel,
  defaultEmail = "",
  hideEmailField = false,
}: {
  kind: keyof typeof ACTIONS;
  submitLabel: string;
  defaultEmail?: string;
  hideEmailField?: boolean;
}) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const msg = useDynamicMessage();
  const { state, pending, form, formRef, formAction, onSubmit, fieldError } = useActionForm({
    schema: emailOnlySchema,
    action: ACTIONS[kind],
    initialState: idleState,
    defaultValues: { email: defaultEmail },
  });
  const emailError = fieldError("email");

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {state.message ? (
        <Alert variant={state.status === "success" ? "success" : "danger"}>
          {msg(state.message)}
        </Alert>
      ) : null}
      {hideEmailField ? (
        <input type="hidden" {...form.register("email")} />
      ) : (
        <FormField
          id="email"
          label={t("email")}
          error={emailError ? msg(`auth.validation.${emailError}`) : undefined}
        >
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
      )}
      <Button
        type="submit"
        variant={hideEmailField ? "secondary" : "primary"}
        size="lg"
        loading={pending}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
