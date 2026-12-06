import { expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

// The studio is desktop-only (≥ 1280 px).
test.use({ viewport: { width: 1440, height: 900 } });

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAAABJRU5ErkJggg==",
  "base64",
);
const DEMO_SONG_2 = "ማሳያ መዝሙር ፪";
const V1 = "ይህ ሁለተኛው የማሳያ መዝሙር ነው";

async function signInEnglish(page: Page) {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await page.goto("/en/dashboard");
  return user;
}

const loaded = (page: Page, selector: string) =>
  page.locator(selector).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);

test("download a service, go offline, and present it", async ({ page, context }) => {
  await signInEnglish(page);
  await page.goto("/en/church/new");
  await page.locator("#church-name").fill(`Offline Church ${Date.now()}`);
  await page.getByTestId("church-submit").click();
  await expect(page).toHaveURL(/\/members$/);
  await page.getByRole("link", { name: "Settings" }).last().click();
  await page
    .getByTestId("logo-input")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("church-logo")).toBeVisible();

  // A church theme with an uploaded background.
  await page.goto("/studio/quick");
  await page
    .getByTestId("bg-upload-input")
    .setInputFiles({ name: "sky.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("bg-upload-thumb")).toHaveCount(1);
  await page.getByTestId("theme-save-as").click();
  await page.getByTestId("theme-name").fill("Offline theme");
  await page.getByTestId("theme-save").click();
  await expect(page.getByTestId("church-theme")).toHaveCount(1);

  // Sermon verses for the service.
  await page.goto("/en/verses/new");
  await page.getByTestId("verse-list-title").fill("Offline verses");
  await page.getByTestId("verse-reference").fill("ሮሜ 5፥1");
  await page.getByTestId("verse-text").fill("ያለ ኢንተርኔት የሚታይ የማሳያ ጥቅስ።");
  await page.getByTestId("verse-add").click();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");

  // A service: a song, then an announcement that uses the theme, then the verses.
  await page.goto("/en/services/new");
  await page.getByTestId("service-title").fill("Offline Sunday");
  await page.getByTestId("add-song").click();
  await page.getByTestId("song-picker-search").fill(DEMO_SONG_2);
  await page.getByTestId("song-picker-option").filter({ hasText: DEMO_SONG_2 }).click();
  await page.getByTestId("add-announcement").click();
  await page.getByTestId("item-text").last().fill("ያለ ኢንተርኔት የቀረበ ማስታወቂያ");
  await page.getByTestId("item-theme").last().click();
  await page.getByRole("option", { name: "Offline theme" }).click();
  await page.getByTestId("add-verses").click();
  await page.getByTestId("verse-picker-option").filter({ hasText: "Offline verses" }).click();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  const serviceId = page.url().split("/").pop()!;

  // Download: only "ready" after verification.
  await page.getByTestId("offline-download-button").click();
  await expect(page.getByTestId("offline-status")).toHaveAttribute("data-status", "ready", {
    timeout: 60_000,
  });

  // No network from here on.
  await context.setOffline(true);
  await page.goto(`/studio/${serviceId}`);
  await expect(page).toHaveURL(new RegExp(`/studio/offline\\?service=${serviceId}$`));
  await expect(page.getByTestId("studio-offline")).toBeVisible();
  await expect(page.getByTestId("set-item")).toHaveCount(3);
  await expect(page.getByTestId("search-offline")).toBeVisible();

  const [display] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByTestId("open-display").click(),
  ]);
  await display.waitForLoadState("domcontentloaded");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(display).toHaveURL(/\/display\/offline\?session=/);

  const text = display.getByTestId("display-text");
  await page.keyboard.press("ArrowRight");
  await expect(text).toContainText(V1);
  await page.keyboard.press("End");
  await page.getByTestId("set-item").nth(1).click();
  await page.getByTestId("slide-thumb").first().click();
  await expect(text).toHaveText("ያለ ኢንተርኔት የቀረበ ማስታወቂያ");
  // The uploaded background comes from the offline copy.
  await expect.poll(() => loaded(display, "[data-background-kind=image] img")).toBe(true);

  // The church logo, offline.
  await page.keyboard.press("l");
  await expect.poll(() => loaded(display, "[data-testid=logo-image]")).toBe(true);
  await page.keyboard.press("l");

  // Refreshing the projector offline brings the slide straight back.
  await display.reload();
  await expect(text).toHaveText("ያለ ኢንተርኔት የቀረበ ማስታወቂያ", { timeout: 5_000 });

  // The sermon verses came with the download.
  await page.keyboard.press("ArrowRight");
  await expect(text.locator("[data-verse-reference]")).toHaveText("ሮሜ 5፥1");
  await expect(text).toContainText("ያለ ኢንተርኔት የሚታይ የማሳያ ጥቅስ።");

  // Any other page offline leads to the list of downloaded services.
  await page.goto("/en/services");
  await expect(page).toHaveURL(/\/studio\/offline$/);
  await expect(page.getByTestId("offline-item")).toContainText("Offline Sunday");
  await context.setOffline(false);
});

test("edits made offline: saved on reconnect, or kept as a draft if someone else changed the service", async ({
  page,
  browser,
}) => {
  const user = await signInEnglish(page);
  await page.goto("/en/services/new");
  await page.getByTestId("service-title").fill("Sync Sunday");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  const url = page.url();

  // 1. Offline edit, nobody else changed it: saved when the connection returns.
  await page.context().setOffline(true);
  await page.getByTestId("service-title").fill("Sync Sunday (offline 1)");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "offline");
  await page.context().setOffline(false);
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await expect(page.getByText("You're back online — your changes were saved.")).toBeVisible();

  // 2. Offline edit while someone else saves a newer version: the server wins.
  await page.context().setOffline(true);
  await page.getByTestId("service-title").fill("My offline title");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "offline");

  const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const otherPage = await other.newPage();
  await signIn(otherPage, user.email, user.password);
  await otherPage.goto(url);
  await otherPage.getByTestId("service-title").fill("Their online title");
  await expect(otherPage.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await other.close();

  await page.context().setOffline(false);
  await expect(page.getByTestId("offline-draft")).toBeVisible();
  await expect(page.getByTestId("service-title")).toHaveValue("Their online title");

  // The draft survives a reload, and can be restored.
  await page.reload();
  await expect(page.getByTestId("offline-draft")).toBeVisible();
  await page.getByTestId("draft-restore").click();
  await expect(page.getByTestId("service-title")).toHaveValue("My offline title");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(page.getByTestId("service-title")).toHaveValue("My offline title");
  await expect(page.getByTestId("offline-draft")).toHaveCount(0);
});
