import { expect, test } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

const V1 = "ይህ ሁለተኛው የማሳያ መዝሙር ነው";
const CHORUS = "ዓለም ሁሉ ይስማ፣ ይህ የማሳያ አዝማች ነው";

test.describe("without an account", () => {
  test("find a public song and present it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/en");
    await page.getByTestId("home-browse").click();
    await expect(page).toHaveURL(/\/en\/library$/);
    await expect(page.getByTestId("guest-banner")).toBeVisible();
    // Search the public library (homophone spelling variants still match).
    await page.getByTestId("library-search").fill("ማሳያ መዝሙር");
    await expect(page).toHaveURL(/q=/);
    await page
      .getByRole("link", { name: /ማሳያ መዝሙር ፪/ })
      .first()
      .click();
    await expect(page.getByTestId("song-title")).toHaveText("ማሳያ መዝሙር ፪");
    await expect(page.getByTestId("lyrics")).toContainText(V1);
    await expect(page.getByTestId("favorite-toggle")).toHaveCount(0);

    // Present it.
    await page.getByTestId("present-song").click();
    await expect(page).toHaveURL(/\/studio\/quick$/);
    await expect(page.getByTestId("set-item")).toHaveText([/ማሳያ መዝሙር ፪/]);
    await expect(page.getByTestId("slide-thumb")).toHaveCount(4);
    await expect(page.getByTestId("guest-add-own")).toBeVisible();
    await expect(page.getByTestId("studio-new-song")).toHaveCount(0);
    await expect(page.getByTestId("church-themes")).toHaveCount(0);

    const [display] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByTestId("open-display").click(),
    ]);
    await display.waitForLoadState("domcontentloaded");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(display.getByTestId("display-text")).toContainText(V1);
    await page.keyboard.press("ArrowRight");
    await expect(display.getByTestId("display-text")).toContainText(CHORUS);

    // The studio's own search finds public songs too.
    await page.getByTestId("studio-search").fill("ማሳያ");
    await expect(page.getByTestId("studio-results").getByRole("listitem")).toHaveCount(3);
  });

  test("adding songs and personal pages ask you to sign in", async ({ page }) => {
    for (const path of ["/en/songs/new", "/en/songs/import", "/en/dashboard", "/en/services"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/en\/login\?next=/);
    }
  });

  test("private songs stay private", async ({ page, browser }) => {
    // Someone adds a song to their own (private) workspace…
    const owner = await browser.newPage();
    const user = await createConfirmedUser();
    await signIn(owner, user.email, user.password);
    await owner.goto("/en/songs/new");
    await owner.locator("#titleAm").fill("የግል የሙከራ መዝሙር");
    await owner.getByTestId("paste-lyrics").click();
    await owner.getByTestId("paste-textarea").fill("የግል መስመር");
    await owner.getByTestId("paste-confirm").click();
    await expect(owner.getByTestId("save-status")).toHaveAttribute("data-status", "saved", {
      timeout: 15_000,
    });
    await expect(owner).toHaveURL(/\/songs\/[0-9a-f-]{36}\/edit$/);
    const songId = owner.url().split("/").at(-2)!;
    await owner.close();

    // …a guest can't open it, find it, or present it.
    await page.goto(`/en/songs/${songId}`);
    await expect(page.getByText("Page not found")).toBeVisible();
    await page.goto(`/en/library?q=${encodeURIComponent("የግል የሙከራ")}`);
    await expect(page.getByRole("link", { name: /የግል የሙከራ መዝሙር/ })).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/studio/quick?add=${songId}`);
    await expect(page.getByTestId("set-item")).toHaveCount(1);
    await expect(page.getByTestId("slide-thumb")).toHaveCount(0);
  });

  test("signed-in people still get their full library", async ({ page }) => {
    const user = await createConfirmedUser();
    await signIn(page, user.email, user.password);
    await page.goto("/en/library");
    await expect(page.getByTestId("guest-banner")).toHaveCount(0);
    await expect(page.getByTestId("new-song")).toBeVisible();
  });
});
