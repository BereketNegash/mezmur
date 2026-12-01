import { devices, expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

// An original placeholder song (not real lyrics), written with spelling variants:
// ሠ (for ሰ), ዓ (for አ), ፀ (for ጸ), ኃ (for ሀ).
const LYRICS = `ቁጥር ፩
ሠላም ለዓለም ይሁን ዛሬ
ፀጋው በዝቶልናል

አዝማች፦
ሃሌ ሉያ እንዘምራለን
ኃይሉ ታላቅ ነው

ቁጥር ፪
ሁለተኛው ቁጥር ይኸው
በደስታ እንሂድ

አዝማች

አዝማች`;

async function createSongByPasting(page: Page, title: string) {
  await page.goto("/am/library");
  await page.getByTestId("new-song").click();
  await expect(page).toHaveURL(/\/am\/songs\/new/);
  await page.getByTestId("paste-lyrics").click();
  await page.getByTestId("paste-textarea").fill(LYRICS);
  await expect(page.getByTestId("paste-found")).toHaveText("3 ክፍሎች ተገኝተዋል");
  await page.getByTestId("paste-confirm").click();
  await expect(page.getByTestId("editor-section")).toHaveCount(3);
  await page.locator("#titleAm").fill(title);
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", {
    timeout: 15_000,
  });
  await expect(page).toHaveURL(/\/am\/songs\/[0-9a-f-]{36}\/edit$/);
}

test("paste an Amharic song, save it, find it by a partial lyric with homophone variants, read it on a phone", async ({
  page,
  browser,
}) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  const title = `የሙከራ መዝሙር ${Date.now()}`;
  await createSongByPasting(page, title);

  // The pasted labels became a singing order without copying lyrics: V1 C V2 C C.
  await expect(page.getByTestId("order-chip")).toHaveText(["V1", "C", "V2", "C", "C"]);

  // Done → reading view.
  await page.getByTestId("editor-done").click();
  await expect(page).toHaveURL(/\/am\/songs\/[0-9a-f-]{36}$/);
  const songUrl = page.url();
  await expect(page.getByTestId("song-title")).toHaveText(title);
  await expect(page.getByTestId("lyrics")).toContainText("ሠላም ለዓለም ይሁን ዛሬ");

  // Search by part of a line, typed with the other spelling (ሰ/ሠ, አ/ዐ, ሀ/ኃ, ጸ/ፀ).
  for (const query of ["ሰላም ለአለም", "ሀይሉ ታላቅ", "ጸጋው በዝቶ"]) {
    await page.goto("/am/library");
    await page.getByTestId("library-search").fill(query);
    await expect(page).toHaveURL(
      new RegExp(`q=${encodeURIComponent(query).replace(/%20/g, "\\+|%20")}`),
    );
    const results = page.getByTestId("song-results");
    await expect(results.getByText(title)).toBeVisible();
  }
  await expect(page.getByTestId("result-line").first()).toHaveText("ፀጋው በዝቶልናል");

  // Read it on a phone.
  const phone = await browser.newContext({ ...devices["Pixel 7"], locale: "en-US" });
  await phone.addCookies(await page.context().cookies());
  const mobile = await phone.newPage();
  await mobile.goto(songUrl);
  await expect(mobile.getByTestId("song-title")).toHaveText(title);
  await expect(mobile.getByTestId("lyrics")).toContainText("ኃይሉ ታላቅ ነው");
  const overflow = await mobile.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const before = await mobile
    .getByTestId("lyrics")
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await mobile.getByRole("button", { name: "ጽሑፉን አግዝፍ" }).click();
  const after = await mobile
    .getByTestId("lyrics")
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(after).toBeGreaterThan(before);
  await phone.close();
});

test("warns about a likely duplicate when adding the same song again", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await createSongByPasting(page, "የተደገመ መዝሙር");
  await page.goto("/am/songs/new");
  await page.locator("#titleAm").fill("የተደገመ መዝሙር");
  await expect(page.getByTestId("duplicate-warning")).toContainText("የተደገመ መዝሙር");
});

test("favourites show up in the library filter and on the dashboard", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await createSongByPasting(page, "ተወዳጅ መዝሙር");
  await page.getByTestId("editor-done").click();
  const toggle = page.getByTestId("favorite-toggle");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toBeEnabled(); // the save has finished

  await page.goto("/am/library?fav=1");
  await expect(page.getByTestId("song-results").getByText("ተወዳጅ መዝሙር")).toBeVisible();
  await page.goto("/am/dashboard");
  await expect(page.getByRole("heading", { name: "ተወዳጆች" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ተወዳጅ መዝሙር" }).first()).toBeVisible();
});

test("the public library lists the demo songs and is searchable with spelling variants", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password); // a new user's saved language is Amharic
  await page.goto("/en/library?scope=public");
  await expect(page.getByTestId("song-results").getByText("ማሳያ መዝሙር ፩")).toBeVisible();
  await page.getByTestId("library-search").fill("ሀይል"); // stored as ኃይል
  await expect(page.getByTestId("result-count")).toHaveText("1 song");
  await page.getByTestId("song-results").getByText("ማሳያ መዝሙር ፪").click();
  await expect(page.getByTestId("lyrics")).toContainText("ኃይልና ብርታት");
  // Demo content is labelled, and a public song has no edit button for a normal user.
  await expect(page.getByText("Demo content", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
});
