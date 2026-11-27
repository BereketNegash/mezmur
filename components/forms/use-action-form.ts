"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useRef, type FormEvent } from "react";
import { useForm, type DefaultValues, type FieldValues } from "react-hook-form";
import type { z } from "zod";

import type { FormState } from "@/lib/validation/form-state";

/**
 * react-hook-form for instant client-side validation + a Server Action for the real
 * work (validated again on the server). Errors are translation keys.
 */
export function useActionForm<
  TSchema extends z.ZodType<FieldValues, FieldValues>,
  TState extends FormState,
>({
  schema,
  action,
  initialState,
  defaultValues,
}: {
  schema: TSchema;
  action: (prev: TState, formData: FormData) => Promise<TState>;
  initialState: TState;
  defaultValues: DefaultValues<z.input<TSchema>>;
}) {
  // TState is a plain object type, so Awaited<TState> is TState; TS can't prove that generically.
  const [state, formAction, pending] = useActionState(
    action as (prev: Awaited<TState>, formData: FormData) => Promise<TState>,
    initialState as Awaited<TState>,
  );
  const form = useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: "onTouched",
  });
  const formRef = useRef<HTMLFormElement>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void form.handleSubmit(() => {
      if (!formRef.current) return;
      const data = new FormData(formRef.current);
      startTransition(() => formAction(data));
    })(event);
  };

  /** Client error first, then the server's error for the same field. */
  const fieldError = (name: string): string | undefined => {
    const clientError = (form.formState.errors as Record<string, { message?: string } | undefined>)[
      name
    ]?.message;
    return clientError ?? state.fieldErrors?.[name];
  };

  return { state, pending, form, formRef, formAction, onSubmit, fieldError };
}

/** Translates a key that comes from server/validation code (not statically known). */
export function useDynamicMessage() {
  const t = useTranslations();
  return (key: string | undefined, values?: Record<string, string | number>) =>
    key ? t(key as Parameters<typeof t>[0], values as never) : undefined;
}
