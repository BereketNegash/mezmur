/**
 * Sermon verses, step 1: a presenter builds a verse list by pasting passages, then edits,
 * reorders (drag and drop), deletes, copies and reuses it. Placeholder text (no Bible text).
 */
import { expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

const saved = (page: Page) =>
  expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");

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
