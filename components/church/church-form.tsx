"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";

import { useDynamicMessage } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useRouter } from "@/i18n/navigation";
import type { FormState } from "@/lib/validation/form-state";

type State = FormState & { slug?: string };

/** Create (no `initial`) or edit a church. Server-validated; errors are translation keys. */
export function ChurchForm({
  action,
  initial,
  readOnly = false,
}: {
  action: (prev: State, formData: FormData) => Promise<State>;
  initial?: {
    name: string;
    city: string;
    country: string;
    defaultLocale: "am" | "en";
    description: string;
  };
  readOnly?: boolean;
}) {
  const t = useTranslations();
  const msg = useDynamicMessage();
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as State);
  const editing = Boolean(initial);

  useEffect(() => {
    if (state.status !== "success") return;
    if (!editing && state.slug) router.push(`/church/${state.slug}/members`);
    if (editing) toast.success(t("church.settings.saved"));
  }, [state, editing, router, t]);

  const err = (field: string) => {
    const key = state.fieldErrors?.[field];
    if (!key) return undefined;
    return key === "nameRequired"
      ? t("church.errors.nameRequired")
      : t("editor.validation.tooLong");
  };

  return (
    <form action={formAction} className="grid max-w-xl gap-4" data-testid="church-form">
      {state.status === "error" && state.message ? <Alert>{msg(state.message)}</Alert> : null}
      <FormField id="church-name" label={t("church.name")} error={err("name")}>
        {(aria) => (
          <Input
            {...aria}
            name="name"
            lang="am"
            defaultValue={initial?.name}
            maxLength={120}
            required
            disabled={readOnly}
          />
        )}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="church-city" label={t("church.city")} error={err("city")}>
          {(aria) => (
            <Input
              {...aria}
              name="city"
              defaultValue={initial?.city}
              maxLength={120}
              disabled={readOnly}
            />
          )}
        </FormField>
        <FormField id="church-country" label={t("church.country")} error={err("country")}>
          {(aria) => (
            <Input
              {...aria}
              name="country"
              defaultValue={initial?.country}
              maxLength={80}
              disabled={readOnly}
            />
          )}
        </FormField>
      </div>
      <FormField id="church-locale" label={t("church.defaultLanguage")}>
        {(aria) => (
          <Select
            name="defaultLocale"
            defaultValue={initial?.defaultLocale ?? "am"}
            disabled={readOnly}
          >
            <SelectTrigger {...aria}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="am">{t("common.languages.am")}</SelectItem>
              <SelectItem value="en">{t("common.languages.en")}</SelectItem>
            </SelectContent>
          </Select>
        )}
      </FormField>
      {editing ? (
        <FormField
          id="church-description"
          label={t("church.description")}
          error={err("description")}
        >
          {(aria) => (
            <Textarea
              {...aria}
              name="description"
              defaultValue={initial?.description}
              maxLength={2000}
              rows={3}
              disabled={readOnly}
            />
          )}
        </FormField>
      ) : null}
      {readOnly ? null : (
        <div>
          <Button type="submit" loading={pending} data-testid="church-submit">
            {editing ? t("common.save") : t("church.create")}
          </Button>
        </div>
      )}
    </form>
  );
}
