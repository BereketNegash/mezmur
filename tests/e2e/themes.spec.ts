import { expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

// The studio is desktop-only (≥ 1280 px).
test.use({ viewport: { width: 1440, height: 900 } });

// A real 1×1 PNG, and a file that claims to be an MP4 (valid header) but can't be played.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const BROKEN_MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x20]),
  Buffer.from("ftypisom"),
  Buffer.alloc(2048, 7),
]);
const DEMO_SONG_2 = "00000000-0000-4000-8000-000000000302";
const CHORUS = "ዓለም ሁሉ ይስማ፣ ይህ የማሳያ አዝማች ነው";

async function signInEnglish(page: Page) {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await page.goto("/en/dashboard");
}

async function openDisplay(page: Page) {
  const [display] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByTestId("open-display").click(),
  ]);
  await display.waitForLoadState("domcontentloaded");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return display;
}

test("a church uploads a logo and backgrounds, saves a theme, and uses it for one service item", async ({
  page,
}) => {
  await signInEnglish(page);
  await page.goto("/en/church/new");
  await page.locator("#church-name").fill(`Theme Church ${Date.now()}`);
  await page.getByTestId("church-submit").click();
  await expect(page).toHaveURL(/\/members$/);

  // Logo in church settings.
  await page.getByRole("link", { name: "Settings" }).last().click();
  await page
    .getByTestId("logo-input")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("church-logo")).toBeVisible();

  // Backgrounds in the studio.
  await page.goto("/studio/quick");
  const display = await openDisplay(page);
  await page.keyboard.press("l");
  // The logo screen shows the church's logo instead of the cross.
  await expect(display.getByTestId("display-logo").getByTestId("logo-image")).toBeVisible();
  await page.keyboard.press("l");

  // A fake file is refused, whatever it's called.
  await page
    .getByTestId("bg-upload-input")
    .setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("<html>") });
  await expect(page.getByText("That file type isn't allowed").first()).toBeVisible();
  await expect(page.getByTestId("bg-upload-thumb")).toHaveCount(0);

  // An image upload is chosen straight away and reaches the projector.
  await page
    .getByTestId("bg-upload-input")
    .setInputFiles({ name: "ሰማይ.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("bg-upload-thumb")).toHaveCount(1);
  const imageRef = await page.getByTestId("bg-upload-thumb").getAttribute("aria-label");
  expect(imageRef).toBe("ሰማይ");
  await expect(display.locator("[data-background-kind=image] img")).toBeVisible();

  // A video that can't be played falls back to the previous built-in background.
  await page.getByTestId("bg-midnight-blue").click();
  await page
    .getByTestId("bg-upload-input")
    .setInputFiles({ name: "loop.mp4", mimeType: "video/mp4", buffer: BROKEN_MP4 });
  await expect(page.getByTestId("bg-upload-thumb")).toHaveCount(2);
  await expect(display.locator("[data-background]")).toHaveAttribute(
    "data-background",
    "midnight-blue",
  );

  // Favourite the image and save the look as a church theme (and the church default).
  await page
    .getByTestId("bg-upload-thumb")
    .filter({ has: page.locator("img") })
    .click();
  await page.getByTestId("bg-favorite").click();
  await expect(page.getByTestId("bg-favorites").getByTestId("bg-upload-thumb")).toHaveCount(1);
  await page.getByTestId("theme-save-as").click();
  await page.getByTestId("theme-name").fill("የሙከራ ገጽታ");
  await page.getByTestId("theme-save").click();
  await expect(page.getByTestId("church-theme")).toHaveText(["የሙከራ ገጽታ"]);
  await page.getByTestId("theme-make-default").click();
  await expect(page.getByTestId("church-theme")).toContainText("Church default");
  await display.close();

  // Plan a service where only the second item uses the theme.
  await page.goto("/en/services/new");
  await page.getByTestId("service-title").fill("ገጽታ ያለው አገልግሎት");
  await page.getByTestId("add-announcement").click();
  await page.getByTestId("item-text").last().fill("የመጀመሪያው ማስታወቂያ");
  await page.getByTestId("add-announcement").click();
  await page.getByTestId("item-text").last().fill("ሁለተኛው ማስታወቂያ");
  await page.getByTestId("item-theme").last().click();
  await page.getByRole("option", { name: "የሙከራ ገጽታ" }).click();
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(page.getByTestId("item-theme").last()).toContainText("የሙከራ ገጽታ");

  await page.getByTestId("planner-present").click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/);
  await page.getByTestId("bg-golden-hour").click();
  const projector = await openDisplay(page);
  await page.keyboard.press("ArrowRight");
  await expect(projector.getByTestId("display-text")).toHaveText("የመጀመሪያው ማስታወቂያ");
  await expect(projector.locator("[data-background]")).toHaveAttribute(
    "data-background",
    "golden-hour",
  );
  await page.keyboard.press("ArrowRight");
  await expect(projector.getByTestId("display-text")).toHaveText("ሁለተኛው ማስታወቂያ");
  await expect(projector.locator("[data-background-kind=image] img")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(projector.locator("[data-background]")).toHaveAttribute(
    "data-background",
    "golden-hour",
  );
});

test("a singing order changed in the studio is saved for the church, not the song", async ({
  page,
  browser,
}) => {
  await signInEnglish(page);
  await page.goto(`/studio/quick?add=${DEMO_SONG_2}`);
  await expect(page.getByTestId("slide-thumb")).toHaveCount(4);

  await page.getByTestId("edit-order").click();
  const dialog = page.getByTestId("order-dialog");
  // Drop the bridge and sing the chorus twice.
  await dialog.getByRole("button", { name: /^Remove B from the order/ }).click();
  await dialog.getByRole("button", { name: "C", exact: true }).click();
  await dialog.getByTestId("order-save").click();
  await expect(page.getByTestId("slide-thumb")).toHaveCount(3);
  await expect(page.getByTestId("slide-thumb").nth(2)).toContainText(CHORUS);

  // Still there after a reload (saved on the server).
  await page.reload();
  await expect(page.getByTestId("slide-thumb")).toHaveCount(3);

  // Another account still sees the song's own order.
  const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const otherPage = await other.newPage();
  const user = await createConfirmedUser();
  await signIn(otherPage, user.email, user.password);
  await otherPage.goto(`/studio/quick?add=${DEMO_SONG_2}`);
  await expect(otherPage.getByTestId("slide-thumb")).toHaveCount(4);
  await other.close();
});
