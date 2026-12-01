import { strToU8, zipSync } from "fflate";
import { expect, test, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

// Original placeholder lyrics written for this test (no real songs).
const para = (text: string, style?: string) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const docx = (body: string, font = "Nyala") =>
  Buffer.from(
    zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>`,
      ),
      "word/fontTable.xml": strToU8(`<w:fonts><w:font w:name="${font}"/></w:fonts>`),
    }),
  );
const slide = (title: string, lines: string[]) =>
  strToU8(
    `<p:sld><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:txBody>${lines
      .map((l) => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`)
      .join("")}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
  );

const HYMNAL = docx(
  para("1. የሙከራ መዝሙር አንድ", "Heading1") +
    para("ቁጥር 1") +
    para("የመጀመሪያው ስንኝ የሙከራ መስመር") +
    para("") +
    para("አዝማች") +
    para("የሙከራ አዝማች መስመር") +
    para("") +
    para("ቁጥር 2") +
    para("ሁለተኛው ስንኝ የሙከራ መስመር") +
    para("") +
    para("አዝማች") +
    para("2. የሙከራ መዝሙር ሁለት", "Heading1") +
    para("የሁለተኛው መዝሙር ብቸኛ መስመር") +
    para("3. የሙከራ መዝሙር ሦስት", "Heading1") +
    para("የሦስተኛው መዝሙር መስመር"),
);
const DECK = Buffer.from(
  zipSync({
    "ppt/slides/slide1.xml": slide("የስላይድ ሙከራ መዝሙር", ["የመጀመሪያው ስላይድ መስመር"]),
    "ppt/slides/slide2.xml": slide("የስላይድ ሙከራ መዝሙር", ["የሁለተኛው ስላይድ መስመር"]),
  }),
);
const LEGACY = docx(para("kxU ymSgN xGz!xB¾R " + "lzlalm yMnR ".repeat(6)), "VG2 Main");
const OLD_DOC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
const PASTED = "የተለጠፈ መዝሙር አንድ\n\nየተለጠፈ መስመር ሀ\n\n\nየተለጠፈ መዝሙር ሁለት\n\nየተለጠፈ መስመር ለ";

async function openImporter(page: Page) {
  await page.goto("/en/library");
  await page.getByTestId("import-songs").click();
  await expect(page).toHaveURL(/\/en\/songs\/import\?workspace=/);
}

test("import songs from Word, PowerPoint and pasted text; repeats are caught", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user.email, user.password);
  await openImporter(page);

  await page.getByTestId("import-files").setInputFiles([
    { name: "Hymnal.docx", mimeType: "application/octet-stream", buffer: HYMNAL },
    { name: "Deck.pptx", mimeType: "application/octet-stream", buffer: DECK },
    { name: "Old.doc", mimeType: "application/msword", buffer: OLD_DOC },
    { name: "Legacy.docx", mimeType: "application/octet-stream", buffer: LEGACY },
  ]);
  const files = page.getByTestId("import-file");
  await expect(files).toHaveCount(4);
  await expect(files.nth(0)).toContainText("3 songs · by headings");
  await expect(files.nth(1)).toContainText("1 song · one song");
  await expect(files.nth(2).getByTestId("import-file-error")).toContainText("Save As");
  await expect(files.nth(3).getByTestId("import-file-error")).toContainText("Unicode");

  await page.getByTestId("import-paste").fill(PASTED);
  const titles = page.getByTestId("import-title");
  await expect(titles).toHaveCount(6);
  const expected = [
    "የሙከራ መዝሙር አንድ",
    "የሙከራ መዝሙር ሁለት",
    "የሙከራ መዝሙር ሦስት",
    "የስላይድ ሙከራ መዝሙር",
    "የተለጠፈ መዝሙር አንድ",
    "የተለጠፈ መዝሙር ሁለት",
  ];
  for (const [i, title] of expected.entries()) await expect(titles.nth(i)).toHaveValue(title);
  await expect(page.getByTestId("import-summary")).toHaveText("6 of 6 songs selected");

  // Rename one, leave one out, and set a singer and the rights for all.
  await titles.nth(2).fill("የተቀየረ ርዕስ");
  await page.getByTestId("import-include").nth(5).uncheck();
  await expect(page.getByTestId("import-summary")).toHaveText("5 of 6 songs selected");
  await page.locator("#import-singers").click();
  await page.getByPlaceholder("Search…").fill("የሙከራ ዘማሪ");
  await page.getByRole("option", { name: "Add artist “የሙከራ ዘማሪ”" }).click();
  await page.keyboard.press("Escape");
  await page.locator("#import-rights").click();
  await page.getByRole("option", { name: "Church use only" }).click();

  await page.getByTestId("import-run").click();
  await expect(page.getByTestId("import-done")).toContainText("5 songs imported");

  // The songs are in the library with their sections and singing order.
  await page.getByTestId("import-open-library").click();
  await expect(page.getByTestId("song-results")).toBeVisible();
  await page.goto(`/en/library?q=${encodeURIComponent("የሙከራ መዝሙር አንድ")}`);
  await page
    .getByRole("link", { name: /የሙከራ መዝሙር አንድ/ })
    .first()
    .click();
  await expect(page.getByTestId("song-title")).toHaveText("የሙከራ መዝሙር አንድ");
  const lyrics = page.getByTestId("lyrics");
  await expect(lyrics).toContainText("የመጀመሪያው ስንኝ የሙከራ መስመር");
  await expect(lyrics).toContainText("የሙከራ አዝማች መስመር");
  await expect(page.getByText("የሙከራ ዘማሪ").first()).toBeVisible();

  await page.goto(`/en/library?q=${encodeURIComponent("የተቀየረ ርዕስ")}`);
  await expect(page.getByRole("link", { name: /የተቀየረ ርዕስ/ }).first()).toBeVisible();
  await page.goto(`/en/library?q=${encodeURIComponent("የተለጠፈ መዝሙር ሁለት")}`);
  await expect(page.getByRole("link", { name: /የተለጠፈ መዝሙር ሁለት/ })).toHaveCount(0);

  // Importing the same file again: the songs are recognised and left out by default.
  await openImporter(page);
  await page
    .getByTestId("import-files")
    .setInputFiles({ name: "Hymnal.docx", mimeType: "application/octet-stream", buffer: HYMNAL });
  // (The renamed song is still recognised by its first line.)
  await expect(page.getByTestId("issue-exists")).toHaveCount(3);
  await expect(page.getByTestId("import-summary")).toHaveText("0 of 3 songs selected");
  await expect(page.getByTestId("import-run")).toBeDisabled();
});
