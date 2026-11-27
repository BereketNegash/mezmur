import { describe, expect, it } from "vitest";

import {
  emailSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import { fieldErrorsFrom } from "@/lib/validation/form-state";
import { profileSchema } from "@/lib/validation/profile";

describe("auth schemas", () => {
  it("normalises email addresses", () => {
    expect(emailSchema.parse("  Selam@Example.COM ")).toBe("selam@example.com");
  });

  it("rejects invalid emails with a translation key", () => {
    const result = emailSchema.safeParse("not-an-email");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("emailInvalid");
  });

  it("requires passwords with letters (any script) and digits", () => {
    const ok = (password: string) =>
      signUpSchema.safeParse({ displayName: "A", email: "a@b.co", password }).success;
    expect(ok("short1")).toBe(false);
    expect(ok("onlyletters")).toBe(false);
    expect(ok("12345678")).toBe(false);
    expect(ok("selam2026")).toBe(true);
    expect(ok("ሰላምሰላም2026")).toBe(true);
  });

  it("caps passwords at 72 characters (bcrypt limit)", () => {
    const result = signUpSchema.safeParse({
      displayName: "A",
      email: "a@b.co",
      password: `a1${"x".repeat(71)}`,
    });
    expect(fieldErrorsFrom(result.error!)).toEqual({ password: "passwordTooLong" });
  });

  it("accepts Amharic display names and trims them", () => {
    const result = signUpSchema.parse({
      displayName: "  ቤተልሔም  ",
      email: "a@b.co",
      password: "abc12345",
    });
    expect(result.displayName).toBe("ቤተልሔም");
  });

  it("reports the first error per field as translation keys", () => {
    const result = signInSchema.safeParse({ email: "bad", password: "" });
    expect(fieldErrorsFrom(result.error!)).toEqual({
      email: "emailInvalid",
      password: "passwordRequired",
    });
  });

  it("requires matching passwords on reset", () => {
    const result = resetPasswordSchema.safeParse({
      password: "abc12345",
      confirmPassword: "abc12346",
    });
    expect(fieldErrorsFrom(result.error!)).toEqual({ confirmPassword: "passwordsDontMatch" });
  });
});

describe("profile schema", () => {
  it("only accepts supported locales", () => {
    expect(profileSchema.safeParse({ displayName: "A", preferredLocale: "am" }).success).toBe(true);
    expect(profileSchema.safeParse({ displayName: "A", preferredLocale: "fr" }).success).toBe(
      false,
    );
  });
});
