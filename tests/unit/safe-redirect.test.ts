import { describe, expect, it } from "vitest";

import { safeRedirectPath } from "@/lib/http/safe-redirect";

describe("safeRedirectPath", () => {
  it.each(["/am/dashboard", "/en/settings?tab=profile", "/"])(
    "allows same-origin path %s",
    (path) => {
      expect(safeRedirectPath(path, "/fallback")).toBe(path);
    },
  );

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "dashboard",
    "",
    "/ok\u0000",
    `/${"a".repeat(600)}`,
    undefined,
    null,
    42,
  ])("rejects %s", (value) => {
    expect(safeRedirectPath(value, "/fallback")).toBe("/fallback");
  });
});
