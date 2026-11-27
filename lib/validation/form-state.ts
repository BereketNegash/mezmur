import type { z } from "zod";

/** Serializable result returned by form Server Actions. */
export type FormState = {
  status: "idle" | "success" | "error";
  /** Translation key for a form-level message. */
  message?: string;
  /** Field name → translation key. */
  fieldErrors?: Record<string, string>;
};

export const idleState: FormState = { status: "idle" };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in out)) out[field] = issue.message;
  }
  return out;
}
