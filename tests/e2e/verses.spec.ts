/**
 * Sermon verses: a presenter builds a verse list by pasting passages, then edits, reorders
 * (drag and drop), deletes, copies and reuses it; the Slides tab shows each slide as the
 * projector will. Placeholder text (no Bible text).
 */
import { expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

const saved = (page: Page) =>
  expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");

/** Slide cards draw their stage only near the screen: bring each one into view. */
async function revealSlides(page: Page) {
  const cards = page.getByTestId("verse-slide");
  const count = await cards.count();
  for (let i = 0; i < count; i++) await cards.nth(i).scrollIntoViewIfNeeded();
}

/** The reference shown on each slide, in order. */
async function slideReferences(page: Page) {
  await revealSlides(page);
  return page.getByTestId("verse-preview-text").locator("[data-verse-reference]").allTextContents();
}

/** Each slide as drawn: does it fit, at what size, and are the side margins equal? */
async function slideLayout(page: Page) {
  await revealSlides(page);
  await page.evaluate(() => document.fonts.ready);
  return page.$$eval("[data-testid=verse-slide]", (cards) =>
    cards.map((card) => {
      const text = card.querySelector<HTMLElement>("[data-testid=verse-preview-text]")!;
      const box = text.parentElement!;
      const stage = card.querySelector("[data-testid=verse-preview-stage]")!;
      const s = stage.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      return {
        fits: text.scrollHeight <= box.clientHeight + 1 && text.scrollWidth <= box.clientWidth + 1,
        fullSize: text.dataset.fontSize === text.dataset.comfortableSize,
        equalMargins: Math.abs(b.left - s.left - (s.right - b.right)) <= 1,
        leftAligned: getComputedStyle(text).textAlign === "left",
        numbers: text.querySelectorAll("[data-verse-number]").length,
      };
    }),
  );
}

async function addPassage(page: Page, reference: string, text: string) {
  await page.getByTestId("verse-reference").fill(reference);
  await page.getByTestId("verse-text").fill(text);
  await page.getByTestId("verse-add").click();
}

test("build, edit, reorder, copy and delete a sermon verse list", async ({ page }) => {
  const user = await createConfirmedUser("ሙከራ ሰባኪ");
  await signIn(page, user.email, user.password);
  await page.goto("/en/dashboard");

  await page.getByTestId("nav-verses").first().click();
  await expect(page).toHaveURL(/\/en\/verses$/);
  await expect(page.getByText("No verse lists yet")).toBeVisible();
  await page.getByTestId("new-verse-list").click();
  await expect(page).toHaveURL(/\/en\/verses\/new$/);

  await page.getByTestId("verse-list-title").fill("Sunday Dec 7 – Hope");

  // A pasted passage with verse numbers in one paragraph is split as you type.
  await page.getByTestId("verse-reference").fill("ሮሜ 5፥1-3");
  await page
    .getByTestId("verse-text")
    .fill("1 የመጀመሪያው የማሳያ ቁጥር። 2. ሁለተኛው የማሳያ ቁጥር። [3] ሦስተኛው የማሳያ ቁጥር።");
  await expect(page.getByTestId("verse-preview-count")).toHaveText("3 verses found");
  await page.getByTestId("verse-add").click();
  await expect(page.getByTestId("verse-text")).toHaveValue("");

  // A second passage whose numbers don't match its reference shows a warning first.
  await page.getByTestId("verse-reference").fill("ዮሐ. 3:16");
  await page.getByTestId("verse-text").fill("16 የአራተኛው ጥቅስ ቃል።\n17 የአምስተኛው ጥቅስ ቃል።");
  await expect(page.getByTestId("verse-mismatch")).toBeVisible();
  await page.getByTestId("verse-reference").fill("ዮሐ. 3:16-17");
  await expect(page.getByTestId("verse-mismatch")).toHaveCount(0);
  await page.getByTestId("verse-add").click();

  // One more without numbers: a single verse.
  await addPassage(page, "መዝሙረ ዳዊት 23፥1", "የመጨረሻው የማሳያ ጥቅስ።");

  const references = page.getByTestId("verse-row-reference");
  await expect(references).toHaveText([
    "ሮሜ 5፥1",
    "ሮሜ 5፥2",
    "ሮሜ 5፥3",
    "ዮሐ. 3:16",
    "ዮሐ. 3:17",
    "መዝሙረ ዳዊት 23፥1",
  ]);
  await expect(page.getByTestId("verse-count")).toHaveText("6 verses");
  await saved(page);
  await expect(page).toHaveURL(/\/en\/verses\/[0-9a-f-]{36}$/);

  // Drag the last verse (Psalm) to the top.
  await page.locator("#verses-heading").evaluate((el) => el.scrollIntoView({ block: "start" }));
  const rows = page.getByTestId("verse-row");
  const handle = rows.last().getByRole("button", { name: /Drag to reorder: መዝሙረ ዳዊት/ });
  const target = rows.first();
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 5 });
  await page.mouse.move(to.x + 20, to.y + 5, { steps: 20 });
  await page.mouse.up();
  await expect(references.first()).toHaveText("መዝሙረ ዳዊት 23፥1");
  // (dnd-kit ignores clicks for 50 ms after a drop; a person never clicks that fast.)
  await saved(page);

  // Move a verse with the buttons (keyboard-friendly alternative to dragging).
  await page.getByRole("button", { name: "Move up: ዮሐ. 3:17" }).click();
  await expect(references).toHaveText([
    "መዝሙረ ዳዊት 23፥1",
    "ሮሜ 5፥1",
    "ሮሜ 5፥2",
    "ሮሜ 5፥3",
    "ዮሐ. 3:17",
    "ዮሐ. 3:16",
  ]);

  // Edit a verse's text and number, delete another.
  await page.getByRole("button", { name: "Edit: ሮሜ 5፥2" }).click();
  await page.getByTestId("verse-edit-text").fill("የተስተካከለው ሁለተኛ ቁጥር።");
  await page.getByTestId("verse-edit-done").click();
  await page.getByRole("button", { name: "Delete: ዮሐ. 3:16" }).click();
  await expect(rows).toHaveCount(5);
  await saved(page);

  // Everything was saved.
  await page.reload();
  await expect(references).toHaveText(["መዝሙረ ዳዊት 23፥1", "ሮሜ 5፥1", "ሮሜ 5፥2", "ሮሜ 5፥3", "ዮሐ. 3:17"]);
  await expect(page.getByTestId("verse-row-text").nth(2)).toHaveText("የተስተካከለው ሁለተኛ ቁጥር።");
  await expect(page.getByTestId("verse-list-title")).toHaveValue("Sunday Dec 7 – Hope");

  // Copy it to reuse it later.
  await page.getByTestId("verse-copy").click();
  await expect(page.getByTestId("verse-list-title")).toHaveValue("Sunday Dec 7 – Hope (copy)");
  await expect(references).toHaveCount(5);
  const copyUrl = page.url();

  await page.goto("/en/verses");
  await expect(page.getByTestId("verse-list-row")).toHaveCount(2);
  await expect(page.getByTestId("verse-list-row").first()).toContainText("5 verses");

  // Delete the copy.
  await page.goto(copyUrl);
  await page.getByTestId("verse-delete-list").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete list" }).click();
  await expect(page).toHaveURL(/\/en\/verses$/);
  await expect(page.getByTestId("verse-list-row")).toHaveCount(1);
  await expect(page.getByTestId("verse-list-row")).toContainText("Sunday Dec 7 – Hope");
});

test("verse lists need an account", async ({ page }) => {
  await page.goto("/en/verses");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fverses$/);
});

test("slides: automatic layout, moving verses, fixed count and long verses", async ({ page }) => {
  const user = await createConfirmedUser("ሙከራ ሰባኪ");
  await signIn(page, user.email, user.password);
  await page.goto("/en/verses/new");
  await page.getByTestId("verse-list-title").fill("Slides test");
  const short = "ይህ የማሳያ ጥቅስ ነው።";
  await addPassage(
    page,
    "ሮሜ 5፥1-12",
    Array.from({ length: 12 }, (_, i) => `${i + 1} ${short}`).join(" "),
  );
  await addPassage(page, "ዮሐ. 3:16", `16 ${short}`);
  await saved(page);

  await page.getByTestId("tab-slides").click();
  const refs = () => expect.poll(() => slideReferences(page));
  // Twelve one-line verses: 5 would fit on a slide, so 3 even slides of 4. A new book starts
  // a new slide.
  await refs().toEqual(["ሮሜ 5፥1-4", "ሮሜ 5፥5-8", "ሮሜ 5፥9-12", "ዮሐ. 3:16"]);
  await expect(page.getByTestId("tab-slides")).toContainText("4");
  await expect(page.getByTestId("verse-slide-count")).toHaveText("4 slides");

  // Drawn by the projector stage: every slide fits at the comfortable size, left-aligned with
  // equal margins and small verse numbers.
  const layout = await slideLayout(page);
  expect(layout.map((l) => l.numbers)).toEqual([4, 4, 4, 1]);
  for (const l of layout)
    expect(l).toMatchObject({ fits: true, fullSize: true, equalMargins: true, leftAligned: true });

  // Move verses between slides.
  await page.getByRole("button", { name: "Move ሮሜ 5፥5 to the previous slide" }).click();
  await refs().toEqual(["ሮሜ 5፥1-5", "ሮሜ 5፥6-8", "ሮሜ 5፥9-12", "ዮሐ. 3:16"]);
  await page.getByRole("button", { name: "Move ዮሐ. 3:16 to the previous slide" }).click();
  await refs().toEqual(["ሮሜ 5፥1-5", "ሮሜ 5፥6-8", "ሮሜ 5፥9-12; ዮሐ. 3:16"]);
  await expect(page.getByRole("button", { name: /Move ሮሜ 5፥6 to/ })).toHaveCount(1);
  await saved(page);

  // Saved with the list.
  await page.reload();
  await page.getByTestId("tab-slides").click();
  await refs().toEqual(["ሮሜ 5፥1-5", "ሮሜ 5፥6-8", "ሮሜ 5፥9-12; ዮሐ. 3:16"]);
  await page.getByTestId("verse-slides-reset").click();
  await refs().toEqual(["ሮሜ 5፥1-4", "ሮሜ 5፥5-8", "ሮሜ 5፥9-12", "ዮሐ. 3:16"]);
  await expect(page.getByTestId("verse-slides-reset")).toHaveCount(0);

  // A fixed number of verses per slide.
  await page.getByTestId("verse-slide-mode").getByText("Fixed number").click();
  await page.getByTestId("verse-per-slide").getByText("3", { exact: true }).click();
  await refs().toEqual(["ሮሜ 5፥1-3", "ሮሜ 5፥4-6", "ሮሜ 5፥7-9", "ሮሜ 5፥10-12", "ዮሐ. 3:16"]);
  await saved(page);
  await page.reload();
  await page.getByTestId("tab-slides").click();
  await expect(page.getByRole("radio", { name: "Fixed number" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "3", exact: true })).toBeChecked();
  await expect(page.getByTestId("verse-slide")).toHaveCount(5);
  await page.getByTestId("verse-slide-mode").getByText("Automatic").click();

  // A verse too long for one slide is split into parts, each with the reference.
  await page.getByTestId("tab-verses").click();
  const long = Array.from({ length: 12 }, () => "ይህ ረጅም የማሳያ ዓረፍተ ነገር ነው፤ በብዙ ቃላት ይቀጥላል።").join(
    " ",
  );
  await addPassage(page, "ኤፌሶን 1፥3", long);
  await page.getByTestId("tab-slides").click();
  await expect(page.getByText("Part 1 of 2")).toBeVisible();
  await expect(page.getByText("Part 2 of 2")).toBeVisible();
  await refs().toEqual(["ሮሜ 5፥1-4", "ሮሜ 5፥5-8", "ሮሜ 5፥9-12", "ዮሐ. 3:16", "ኤፌሶን 1፥3", "ኤፌሶን 1፥3"]);
  await expect(page.locator('[data-testid=verse-slide][data-overfull="true"]')).toHaveCount(0);
});

test.describe("with reduce motion switched on", () => {
  // Auto-fit must measure the new size at once even when every element has a tiny transition.
  test.use({ reducedMotion: "reduce" });

  test("slides use the studio's look and the themes; crowded slides get smaller text", async ({
    page,
  }) => {
    const user = await createConfirmedUser("ሙከራ ሰባኪ");
    await signIn(page, user.email, user.password);

    // The studio on this computer shows the Daylight theme on a 4:3 screen.
    await page.goto("/studio/quick");
    await page
      .getByTestId("appearance-panel")
      .getByRole("button", { name: /^(Daylight|የቀን ብርሃን)$/ })
      .click();
    await page.getByTestId("aspect-select").click();
    await page.getByRole("option", { name: /^4\:3/ }).click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const key = Object.keys(localStorage).find((k) => k.startsWith("mezmur.studio.theme."));
          const theme = key ? JSON.parse(localStorage.getItem(key)!) : null;
          return theme && `${theme.typography.color} ${theme.aspect.w}:${theme.aspect.h}`;
        }),
      )
      .toBe("#10131c 4:3");

    await page.goto("/en/verses/new");
    await page.getByTestId("verse-list-title").fill("Looks test");
    const short = "ይህ የማሳያ ጥቅስ ነው።";
    await addPassage(
      page,
      "ሮሜ 5፥1-6",
      Array.from({ length: 6 }, (_, i) => `${i + 1} ${short} ${short} ${short} ${short}`).join(" "),
    );
    await saved(page);
    await page.getByTestId("tab-slides").click();

    // The preview starts with the studio's look and screen shape.
    await expect(page.getByTestId("verse-preview-look")).toHaveText(
      "Current studio look on this computer",
    );
    await expect(page.getByRole("radio", { name: "4:3" })).toBeChecked();
    const text = page.getByTestId("verse-preview-text").first();
    const stage = page.getByTestId("verse-preview-stage").first();
    await expect(text).toHaveCSS("color", "rgb(16, 19, 28)");
    await expect(stage.locator("[data-background]").first()).toHaveAttribute(
      "data-background",
      "soft-clouds",
    );
    expect(await slideLayout(page)).not.toContainEqual(expect.objectContaining({ fits: false }));

    // Another theme: its colours and font; the choice is remembered on this computer.
    await page.getByTestId("verse-preview-look").click();
    await page.getByRole("option", { name: "Golden" }).click();
    await expect(text).toHaveCSS("color", "rgb(255, 246, 224)");
    await expect(stage.locator("[data-background]").first()).toHaveAttribute(
      "data-background",
      "golden-hour",
    );
    expect(await text.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Serif/);
    await page.reload();
    await page.getByTestId("tab-slides").click();
    await expect(page.getByTestId("verse-preview-look")).toHaveText("Golden");

    // Six long verses on one 16:9 slide: more than fits comfortably, so the text there is
    // smaller, still inside the slide.
    await page.getByTestId("verse-preview-shape").getByText("16:9").click();
    await page.getByTestId("verse-slide-mode").getByText("Fixed number").click();
    await page.getByTestId("verse-per-slide").getByText("6", { exact: true }).click();
    await expect(page.getByTestId("verse-slide")).toHaveCount(1);
    await expect(page.getByTestId("verse-slide")).toHaveAttribute("data-overfull", "true");
    await expect(page.getByText("A lot of text")).toBeVisible();
    await expect
      .poll(async () => (await slideLayout(page))[0])
      .toMatchObject({ fits: true, fullSize: false, equalMargins: true, numbers: 6 });
    const size = Number(await text.getAttribute("data-font-size"));
    expect(size).toBeGreaterThan(40);
    expect(size).toBeLessThan(Number(await text.getAttribute("data-comfortable-size")));
  });
});

/** Opens the projector window from the studio and closes the help that comes with it. */
async function openDisplay(studio: Page) {
  const [display] = await Promise.all([
    studio.waitForEvent("popup"),
    studio.getByTestId("open-display").click(),
  ]);
  await display.waitForLoadState("domcontentloaded");
  await studio.keyboard.press("Escape");
  await expect(studio.getByRole("dialog")).toHaveCount(0);
  return display;
}

test("a verse list in the order of service, presented with the keyboard", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const user = await createConfirmedUser("ሙከራ ሰባኪ");
  await signIn(page, user.email, user.password);

  // The preacher's verses: two per slide.
  await page.goto("/en/verses/new");
  await page.getByTestId("verse-list-title").fill("Sunday Dec 7 – Hope");
  await addPassage(page, "ሮሜ 5፥1-3", "1 የመጀመሪያው የማሳያ ቁጥር። 2 ሁለተኛው የማሳያ ቁጥር። 3 ሦስተኛው የማሳያ ቁጥር።");
  await page.getByTestId("tab-slides").click();
  await page.getByTestId("verse-slide-mode").getByText("Fixed number").click();
  await page.getByTestId("verse-per-slide").getByText("2", { exact: true }).click();
  await saved(page);
  const listUrl = page.url();

  // "Present" opens the quick studio with the list selected.
  await page.getByTestId("verse-present").click();
  await expect(page).toHaveURL(/\/studio\/quick$/);
  await expect(page.getByTestId("set-item")).toHaveCount(1);
  await expect(page.getByTestId("set-item")).toContainText("Sunday Dec 7 – Hope");
  await expect(page.getByTestId("set-item-verses")).toHaveCount(1);
  await expect(page.getByTestId("slide-thumb-reference")).toHaveText(["ሮሜ 5፥1-2", "ሮሜ 5፥3"]);

  // The service order: an announcement, the sermon verses, a blank slide.
  await page.goto("/en/services/new");
  await page.getByTestId("service-title").fill("Sunday worship");
  await page.getByTestId("add-announcement").click();
  const announcement = page.getByTestId("service-item").last();
  await announcement.getByTestId("item-title").fill("Welcome");
  await announcement.getByTestId("item-text").fill("እንኳን ደህና መጡ");
  await page.getByTestId("add-blank").click();
  await page.getByTestId("add-verses").click();
  const picker = page.getByRole("dialog");
  await expect(picker.getByTestId("verse-picker-new")).toHaveAttribute("href", "/en/verses/new");
  await picker
    .getByTestId("verse-picker-option")
    .filter({ hasText: "Sunday Dec 7 – Hope" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const verses = page.getByTestId("service-item").last();
  await expect(verses).toHaveAttribute("data-kind", "verses");
  await expect(verses.getByTestId("item-verse-count")).toHaveText("3 verses");
  await expect(verses.getByTestId("item-open-verses")).toHaveAttribute(
    "href",
    new URL(listUrl).pathname,
  );
  // Between the songs and announcements, wherever the preacher speaks.
  await page.getByRole("button", { name: "Move Sunday Dec 7 – Hope up" }).click();
  await expect(page.getByTestId("item-name")).toHaveText([
    "Welcome",
    "Sunday Dec 7 – Hope",
    "Blank",
  ]);
  await saved(page);
  await page.reload();
  await expect(page.getByTestId("item-name")).toHaveText([
    "Welcome",
    "Sunday Dec 7 – Hope",
    "Blank",
  ]);
  const plannerUrl = page.url();

  // Present: → / PageDown / ↓ forward, ← back, B black, C clear (background stays).
  await page.getByTestId("planner-present").click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("set-item")).toHaveCount(3);
  const display = await openDisplay(page);
  const text = display.getByTestId("display-text");
  const reference = text.locator("[data-verse-reference]");

  await page.keyboard.press("ArrowRight");
  await expect(text).toHaveText("እንኳን ደህና መጡ");
  await page.keyboard.press("PageDown");
  await expect(reference).toHaveText("ሮሜ 5፥1-2");
  await expect(text.locator("[data-verse-number]")).toHaveText(["1", "2"]);
  await expect(text).toContainText("ሁለተኛው የማሳያ ቁጥር።");
  await expect(text).toHaveCSS("text-align", "left");
  // (The studio follows the language last chosen: English or Amharic.)
  await expect(page.getByTestId("slide-position")).toHaveText(/^(Slide 1 of 2|ስላይድ 1 ከ2)$/);
  await page.keyboard.press("ArrowDown");
  await expect(reference).toHaveText("ሮሜ 5፥3");
  await page.keyboard.press("ArrowLeft");
  await expect(reference).toHaveText("ሮሜ 5፥1-2");

  await page.keyboard.press("b");
  await expect(display.getByTestId("display-black")).toHaveAttribute("data-on", "true");
  await page.keyboard.press("b");
  await expect(display.getByTestId("display-black")).toHaveAttribute("data-on", "false");
  await page.keyboard.press("c");
  await expect(text).toHaveCount(0);
  await expect(display.locator("[data-background]")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(reference).toHaveText("ሮሜ 5፥3");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("slide-position")).toHaveText(/^(Slide 1 of 1|ስላይድ 1 ከ1)$/);
  await expect(reference).toHaveCount(0);

  // A corrected verse reaches the studio when the presenter comes back to it.
  const editor = await context.newPage();
  await editor.setViewportSize({ width: 1440, height: 900 });
  await editor.goto(listUrl);
  await editor.getByRole("button", { name: "Edit: ሮሜ 5፥3" }).click();
  await editor.getByTestId("verse-edit-text").fill("የተስተካከለው ሦስተኛ ቁጥር።");
  await editor.getByTestId("verse-edit-done").click();
  await saved(editor);
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByTestId("set-item").nth(1).click();
  await expect(page.getByTestId("slide-thumb").nth(1)).toContainText("የተስተካከለው ሦስተኛ ቁጥር።");
  await page.getByTestId("slide-thumb").nth(1).click();
  await expect(text).toContainText("የተስተካከለው ሦስተኛ ቁጥር።");

  // A list deleted after planning is flagged in the planner and skipped in the studio.
  await editor.getByTestId("verse-delete-list").click();
  await editor.getByRole("alertdialog").getByRole("button", { name: "Delete list" }).click();
  await expect(editor).toHaveURL(/\/en\/verses$/);
  await editor.goto(plannerUrl);
  await expect(editor.getByTestId("item-verses-missing")).toBeVisible();
  await editor.goto(`/studio/${plannerUrl.split("/").pop()}`);
  await expect(editor.getByTestId("set-item")).toHaveCount(2);
  await display.close();
  await editor.close();
});
