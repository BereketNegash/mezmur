import { describe, expect, it } from "vitest";

import { authErrorKey } from "@/lib/auth/errors";

describe("authErrorKey", () => {
  it.each([
    ["invalid_credentials", "auth.errors.invalidCredentials"],
    ["email_not_confirmed", "auth.errors.emailNotConfirmed"],
    ["weak_password", "auth.errors.weakPassword"],
    ["otp_expired", "auth.errors.linkInvalid"],
    ["over_email_send_rate_limit", "common.errors.rateLimited"],
    ["something_new", "common.errors.generic"],
    [undefined, "common.errors.generic"],
  ])("maps %s → %s", (code, key) => {
    expect(authErrorKey(code)).toBe(key);
  });
});
