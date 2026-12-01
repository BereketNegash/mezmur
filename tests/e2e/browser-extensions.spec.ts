import { expect, test } from "@playwright/test";

/**
 * Edge autofill and password-manager extensions add attributes (e.g. `fdprocessedid`) to
 * form controls before React hydrates. That must not produce hydration errors.
 */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    new MutationObserver(() => {
      document
        .querySelectorAll(
          "input:not([fdprocessedid]), button:not([fdprocessedid]), textarea:not([fdprocessedid])",
        )
        .forEach((el, i) => el.setAttribute("fdprocessedid", `x${i}`));
    }).observe(document, { childList: true, subtree: true });
  });
});

for (const path of ["/am", "/en/register", "/am/login", "/en/forgot-password"]) {
  test(`no hydration errors with autofill attributes on ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" && m.text().includes("hydrat")) errors.push(m.text().slice(0, 200));
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}
