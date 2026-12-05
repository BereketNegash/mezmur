import { expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

// The studio is desktop-only (≥ 1280 px).
test.use({ viewport: { width: 1440, height: 900 } });

const DEMO_SONG_2 = "00000000-0000-4000-8000-000000000302";
const V1 = "ይህ ሁለተኛው የማሳያ መዝሙር ነው";
const CHORUS = "ዓለም ሁሉ ይስማ፣ ይህ የማሳያ አዝማች ነው";
const BRIDGE_1 = "ድልድዩ እዚህ ይጀምራል";
const BRIDGE_2 = "ከመስመሩ በኋላ አዲስ ስላይድ ይጀምራል";

async function openStudioWithDemoSong(page: Page) {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await page.goto(`/studio/quick?add=${DEMO_SONG_2}`);
  await expect(page.getByTestId("slide-thumb")).toHaveCount(4);
}

async function openDisplay(page: Page) {
  const [display] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByTestId("open-display").click(),
  ]);
  await display.waitForLoadState("domcontentloaded");
  // Close the "how to put this on the projector" help so studio shortcuts work again.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return display;
}

const displayText = (display: Page) => display.getByTestId("display-text");

test("two windows stay in sync; refreshing the display restores the current slide", async ({
  page,
}) => {
  await openStudioWithDemoSong(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("slide-position")).toHaveText("ስላይድ 1 ከ4");

  const display = await openDisplay(page);
  await expect(displayText(display)).toContainText(V1);
  await expect(page.getByTestId("display-status")).toHaveAttribute("data-status", "connected", {
    timeout: 10_000,
  });

  // Keyboard navigation: → / Space / PageDown forward, ← / PageUp back.
  await page.keyboard.press("ArrowRight");
  await expect(displayText(display)).toContainText(CHORUS);
  await page.keyboard.press(" ");
  await expect(displayText(display)).toHaveText(BRIDGE_1);
  await page.keyboard.press("PageDown");
  await expect(displayText(display)).toHaveText(BRIDGE_2);
  await page.keyboard.press("PageUp");
  await expect(displayText(display)).toHaveText(BRIDGE_1);
  await page.keyboard.press("ArrowLeft");
  await expect(displayText(display)).toContainText(CHORUS);

  // Clicking a thumbnail goes live on it.
  await page.getByTestId("slide-thumb").nth(3).click();
  await expect(displayText(display)).toHaveText(BRIDGE_2);

  // Refreshing the display shows the same slide straight away.
  await display.reload();
  await expect(displayText(display)).toHaveText(BRIDGE_2, { timeout: 3_000 });
  await page.keyboard.press("Home");
  await expect(displayText(display)).toContainText(V1);
});

test("black, clear and logo", async ({ page }) => {
  await openStudioWithDemoSong(page);
  await page.keyboard.press("ArrowRight");
  const display = await openDisplay(page);
  await expect(displayText(display)).toContainText(V1);

  // B: everything black.
  await page.keyboard.press("b");
  await expect(display.getByTestId("display-black")).toHaveAttribute("data-on", "true");
  await expect(page.getByTestId("toggle-black")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("b");
  await expect(display.getByTestId("display-black")).toHaveAttribute("data-on", "false");

  // C: words hidden, background kept.
  await page.keyboard.press("c");
  await expect(displayText(display)).toHaveCount(0);
  await expect(display.locator("[data-background]")).toHaveCount(1);
  // Showing the next slide brings the words back.
  await page.keyboard.press("ArrowRight");
  await expect(displayText(display)).toContainText(CHORUS);

  // L: logo screen.
  await page.getByTestId("toggle-logo").click();
  await expect(display.getByTestId("display-logo")).toBeVisible();
  await expect(displayText(display)).toHaveCount(0);
  await page.keyboard.press("l");
  await expect(display.getByTestId("display-logo")).toHaveCount(0);
  await expect(displayText(display)).toContainText(CHORUS);
});

test("number keys + Enter jump; shortcuts are ignored while typing", async ({ page }) => {
  await openStudioWithDemoSong(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("3");
  await expect(page.getByTestId("jump-buffer")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("slide-position")).toHaveText("ስላይድ 3 ከ4");
  await page.keyboard.press("End");
  await expect(page.getByTestId("slide-position")).toHaveText("ስላይድ 4 ከ4");

  // Typing in the search box must not move slides or black the screen.
  await page.getByTestId("studio-search").click();
  await page.keyboard.type("b c l 1");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press(" ");
  await expect(page.getByTestId("slide-position")).toHaveText("ስላይድ 4 ከ4");
  await expect(page.getByTestId("toggle-black")).toHaveAttribute("aria-pressed", "false");
  // (← moved the text cursor inside the field, as it should.)
  await expect(page.getByTestId("studio-search")).toHaveValue(/^b c l {1,2}1 ?$/);
});

test("refreshing the presenter recovers the live slide", async ({ page }) => {
  await openStudioWithDemoSong(page);
  const display = await openDisplay(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(displayText(display)).toContainText(CHORUS);

  await page.reload();
  await expect(page.getByTestId("slide-position")).toHaveText("ስላይድ 2 ከ4");
  await page.keyboard.press("ArrowRight");
  await expect(displayText(display)).toHaveText(BRIDGE_1);
});

test("works without BroadcastChannel (localStorage fallback)", async ({ page, context }) => {
  await context.addInitScript(() => {
    // @ts-expect-error -- simulate a browser without BroadcastChannel
    delete window.BroadcastChannel;
  });
  await openStudioWithDemoSong(page);
  await page.keyboard.press("ArrowRight");
  const display = await openDisplay(page);
  expect(await display.evaluate(() => typeof window.BroadcastChannel)).toBe("undefined");
  await expect(displayText(display)).toContainText(V1);
  await page.keyboard.press("ArrowRight");
  await expect(displayText(display)).toContainText(CHORUS);
  await expect(page.getByTestId("display-status")).toHaveAttribute("data-status", "connected", {
    timeout: 10_000,
  });
});

test("quick-add a new song in the studio and present it; Amharic never clips at any screen shape", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await page.goto("/studio/quick");

  // Long, original placeholder lines (not real lyrics) to stress the layout.
  const long1 = "ይህ እጅግ በጣም ረጅም የሆነ የሙከራ መስመር ነው፤ ስክሪኑ ምንም ያህል ጠባብ ቢሆን ፊደላቱ መቆረጥ የለባቸውም።";
  const long2 = "ሁለተኛው ረጅም መስመር ደግሞ ሠላምና ፀጋ፣ ኃይልና ዓለም የሚሉ ቃላትን ይዟል፤ ይህም ለፍለጋ ሙከራ ነው።";
  await page.getByTestId("studio-new-song").click();
  await page.getByTestId("quick-title").fill("የስቱዲዮ ሙከራ መዝሙር");
  await page
    .getByTestId("quick-lyrics")
    .fill(`ቁጥር ፩\n${long1}\n${long2}\nአጭር መስመር\nሌላ አጭር መስመር\n\nአዝማች\nሃሌ ሉያ`);
  await page.getByTestId("quick-save").click();
  await expect(page.getByTestId("set-item")).toHaveCount(1);
  await expect(page.getByTestId("set-item")).toContainText("የስቱዲዮ ሙከራ መዝሙር");
  // Each long line weighs two lines, so the verse becomes two slides: both long lines on
  // the first, the two short ones on the second — plus the chorus.
  await expect(page.getByTestId("slide-thumb")).toHaveCount(3);

  await page.getByTestId("slide-thumb").first().click();
  const display = await openDisplay(page);
  // The fullest slide (two long lines) is the one to check at every screen shape.
  await expect(displayText(display)).toContainText(long1);
  await expect(displayText(display)).toContainText(long2);

  const presets = ["16:9", "16:10", "4:3", "9:16", "21:9", "32:9", "3:1", "4:1"];
  for (const preset of presets) {
    await page.getByTestId("aspect-select").click();
    await page.getByRole("option", { name: new RegExp(`^${preset.replace(":", "\\:")}`) }).click();
    await expect(page.getByTestId("aspect-select")).toContainText(preset);
    await display.waitForTimeout(150);
    const check = await display.evaluate(() => {
      const text = document.querySelector<HTMLElement>("[data-testid=display-text]")!;
      const box = text.parentElement!;
      const stage = document
        .querySelector<HTMLElement>("[data-testid=display-stage]")!
        .getBoundingClientRect();
      const r = text.getBoundingClientRect();
      return {
        fitsBox:
          text.scrollHeight <= box.clientHeight + 1 && text.scrollWidth <= box.clientWidth + 1,
        insideStage:
          r.left >= stage.left - 1 &&
          r.right <= stage.right + 1 &&
          r.top >= stage.top - 1 &&
          r.bottom <= stage.bottom + 1,
        fontSize: Number(text.dataset.fontSize),
        lineHeight:
          Number.parseFloat(getComputedStyle(text).lineHeight) /
          Number.parseFloat(getComputedStyle(text).fontSize),
      };
    });
    expect(check, preset).toMatchObject({ fitsBox: true, insideStage: true });
    expect(check.fontSize, preset).toBeGreaterThan(0);
    // Ethiopic needs generous line height so ascenders/descenders never collide.
    expect(check.lineHeight, preset).toBeGreaterThanOrEqual(1.4);
  }
});

test.describe("with reduce motion switched on", () => {
  test.use({ reducedMotion: "reduce" });

  // Every element gets a tiny transition under reduce motion; auto-fit must still measure the
  // new size (it used to measure the old one and leave long lines running off the screen).
  test("long lyric lines still fit the screen", async ({ page }) => {
    const user = await createConfirmedUser();
    await signIn(page, user.email, user.password);
    await page.goto("/studio/quick");
    const long = "ይህ እጅግ በጣም ረጅም የሆነ የሙከራ መስመር ነው፤ ስክሪኑ ምንም ያህል ጠባብ ቢሆን ፊደላቱ መቆረጥ የለባቸውም።";
    await page.getByTestId("studio-new-song").click();
    await page.getByTestId("quick-title").fill("የእንቅስቃሴ ሙከራ");
    await page.getByTestId("quick-lyrics").fill(`ቁጥር ፩\n${long}\n${long}\n${long}`);
    await page.getByTestId("quick-save").click();
    await page.getByTestId("slide-thumb").first().click();
    const text = page.getByTestId("preview-text");
    await expect(text).toContainText(long);
    await expect
      .poll(() =>
        text.evaluate((el) => {
          const box = el.parentElement!;
          return el.scrollHeight <= box.clientHeight + 1 && el.scrollWidth <= box.clientWidth + 1;
        }),
      )
      .toBe(true);
  });
});

test("“Present” on a song page opens the studio with that song in the set", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await page.goto(`/am/songs/${DEMO_SONG_2}`);
  await page.getByTestId("present-song").click();
  await expect(page).toHaveURL(/\/studio\/quick$/);
  await expect(page.getByTestId("set-item")).toHaveText([/ማሳያ መዝሙር ፪/]);
  await expect(page.getByTestId("slide-thumb")).toHaveCount(4);
  // The sidebar also links to the studio.
  await page.goto("/am/dashboard");
  await expect(page.getByTestId("nav-studio")).toHaveAttribute("href", "/studio/quick");
});
