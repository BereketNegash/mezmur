import { z } from "zod";

/**
 * Auth form schemas, shared by the client forms and the Server Actions. Error messages
 * are translation keys under `auth.validation`.
 */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "emailInvalid" }).max(254, { error: "emailInvalid" }));

export const newPasswordSchema = z
  .string()
  .min(8, { error: "passwordMin" })
  .max(72, { error: "passwordTooLong" })
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), { error: "passwordLettersDigits" });

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, { error: "displayNameRequired" })
  .max(80, { error: "displayNameTooLong" });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: "passwordRequired" }).max(72, { error: "passwordTooLong" }),
});

export const signUpSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const emailOnlySchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: newPasswordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    error: "passwordsDontMatch",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export type ValidationKey =
  | "emailInvalid"
  | "passwordRequired"
  | "passwordMin"
  | "passwordTooLong"
  | "passwordLettersDigits"
  | "passwordsDontMatch"
  | "displayNameRequired"
  | "displayNameTooLong";
