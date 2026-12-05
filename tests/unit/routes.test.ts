import { describe, expect, it } from "vitest";

import { requiresSignIn, studioRequiresSignIn } from "@/lib/auth/routes";

describe("who needs an account", () => {
  it("anyone can browse the public library and read songs", () => {
    expect(requiresSignIn("/library")).toBe(false);
    expect(requiresSignIn("/songs/00000000-0000-4000-8000-000000000302")).toBe(false);
    expect(requiresSignIn("/")).toBe(false);
  });

  it("adding, importing and editing songs need an account", () => {
    expect(requiresSignIn("/songs/new")).toBe(true);
    expect(requiresSignIn("/songs/import")).toBe(true);
    expect(requiresSignIn("/songs/abc/edit")).toBe(true);
  });

  it("personal and church pages need an account", () => {
    for (const path of [
      "/dashboard",
      "/settings",
      "/church/new",
      "/church/c-1/members",
      "/services",
      "/services/new",
      "/verses",
      "/verses/new",
      "/verses/00000000-0000-4000-8000-000000000001",
    ])
      expect(requiresSignIn(path), path).toBe(true);
  });

  it("guests may use the quick studio only", () => {
    expect(studioRequiresSignIn("/studio/quick")).toBe(false);
    expect(studioRequiresSignIn("/studio/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b")).toBe(true);
    expect(studioRequiresSignIn("/studio/offline")).toBe(true);
  });
});
