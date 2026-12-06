import { expect, test, type Browser, type Page } from "@playwright/test";

import { createConfirmedUser, signIn } from "./helpers";

/** Signs in (new accounts land in Amharic), then switches to English pages for readable labels. */
async function signInEnglish(page: Page, email: string, password: string) {
  await signIn(page, email, password);
  await page.goto("/en/dashboard");
}

// The studio is desktop-only (≥ 1280 px).
test.use({ viewport: { width: 1440, height: 900 } });

const CHORUS = "ዓለም ሁሉ ይስማ፣ ይህ የማሳያ አዝማች ነው";
const V1 = "ይህ ሁለተኛው የማሳያ መዝሙር ነው";

async function createChurch(page: Page, name: string) {
  await page.goto("/en/church/new");
  await page.locator("#church-name").fill(name);
  await page.locator("#church-city").fill("Addis Ababa");
  await page.getByTestId("church-submit").click();
  await expect(page).toHaveURL(/\/en\/church\/c-[0-9a-f]+\/members$/);
  await expect(page.getByTestId("church-name")).toHaveText(name);
}

async function invite(page: Page, email: string, role: string): Promise<string> {
  await page.locator("#invite-email").fill(email);
  await page.getByTestId("invite-role").click();
  await page.getByRole("option", { name: role, exact: true }).click();
  await page.getByTestId("invite-send").click();
  const link = page.getByTestId("invite-link");
  await expect(link).toHaveValue(/\/invite\//);
  await expect(page.getByTestId("pending-invites")).toContainText(email);
  return link.inputValue();
}

async function newUserPage(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const user = await createConfirmedUser();
  await signInEnglish(page, user.email, user.password);
  return { page, user, context };
}

/** Builds "Sunday worship" with every item kind; returns the planner URL. */
async function buildService(page: Page) {
  await page.goto("/en/services");
  await page.getByTestId("new-service").click();
  await page.getByTestId("service-title").fill("Sunday worship");
  await page.getByTestId("service-date").fill("2026-12-06");

  // A song, but only its chorus.
  await page.getByTestId("add-song").click();
  await page.getByTestId("song-picker-search").fill("ማሳያ መዝሙር ፪");
  await page.getByTestId("song-picker-option").filter({ hasText: "ማሳያ መዝሙር ፪" }).click();
  const song = page.getByTestId("service-item").last();
  await song.getByTestId("item-part").click();
  await page.getByRole("option", { name: /^Only: Chorus/ }).click();
  await expect(song.getByTestId("item-part")).toContainText("Only: Chorus");

  await page.getByTestId("add-scripture").click();
  const scripture = page.getByTestId("service-item").last();
  await scripture.getByTestId("item-reference").fill("መዝሙር 23:1");
  await scripture.getByTestId("item-text").fill("የማሳያ ጥቅስ ጽሑፍ");

  await page.getByTestId("add-blank").click();

  // An announcement, moved to the top.
  await page.getByTestId("add-announcement").click();
  const announcement = page.getByTestId("service-item").last();
  await announcement.getByTestId("item-title").fill("Welcome");
  await announcement.getByTestId("item-text").fill("እንኳን ደህና መጡ");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Move Welcome up" }).click();
  await expect(page.getByTestId("item-name")).toHaveText([
    "Welcome",
    "ማሳያ መዝሙር ፪",
    "መዝሙር 23:1",
    "Blank",
  ]);

  await page.getByTestId("toggle-ready").click();
  await expect(page.getByTestId("service-status")).toHaveText("Ready");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await expect(page).toHaveURL(/\/en\/services\/[0-9a-f-]{36}$/);
  return page.url();
}

test("a worship leader builds a service and an operator on another account presents it", async ({
  page,
  browser,
}) => {
  const leader = await createConfirmedUser("ሙከራ መሪ");
  await signInEnglish(page, leader.email, leader.password);
  const church = `Test Church ${Date.now()}`;
  await createChurch(page, church);

  // Invite the operator (another account).
  const operator = await newUserPage(browser);
  const link = await invite(page, operator.user.email, "Operator");

  const plannerUrl = await buildService(page);
  const serviceId = plannerUrl.split("/").pop()!;

  // Reloading shows exactly what was saved.
  await page.reload();
  await expect(page.getByTestId("item-name")).toHaveText([
    "Welcome",
    "ማሳያ መዝሙር ፪",
    "መዝሙር 23:1",
    "Blank",
  ]);
  await expect(page.getByTestId("service-items").getByTestId("item-part")).toContainText(
    "Only: Chorus",
  );

  // The operator accepts the invitation and finds the service.
  await operator.page.goto(link);
  await expect(operator.page.getByTestId("invite-page")).toContainText(church);
  await operator.page.getByTestId("accept-invite").click();
  // The link is in the church's language (Amharic by default).
  await expect(operator.page).toHaveURL(/\/am\/dashboard\?notice=joined/);
  await expect(operator.page.getByRole("main")).toContainText("ቤተ ክርስቲያኑን ተቀላቅለዋል");
  await operator.page.goto("/en/dashboard");
  await expect(operator.page.getByTestId("workspace-switcher").first()).toContainText(church);
  await operator.page.getByTestId("nav-services").click();
  await expect(operator.page.getByTestId("service-row")).toContainText("Sunday worship");
  await expect(operator.page.getByTestId("new-service")).toHaveCount(0);

  // Operators can read the plan but not change it.
  await operator.page.goto(`/en/services/${serviceId}`);
  await expect(operator.page.getByTestId("service-title")).toHaveValue("Sunday worship");
  await expect(operator.page.getByTestId("add-items")).toHaveCount(0);

  // …and present it.
  await operator.page.goto("/en/services");
  await operator.page.getByTestId("present-service").click();
  await expect(operator.page).toHaveURL(new RegExp(`/studio/${serviceId}$`));
  await expect(operator.page.getByTestId("studio-service-title")).toHaveText("Sunday worship");
  await expect(operator.page.getByTestId("set-item")).toHaveCount(4);
  await expect(operator.page.getByTestId("set-item").first()).toContainText("Welcome");

  const [display] = await Promise.all([
    operator.page.waitForEvent("popup"),
    operator.page.getByTestId("open-display").click(),
  ]);
  await display.waitForLoadState("domcontentloaded");
  // Close the "how to put this on the projector" help so studio shortcuts work again.
  await operator.page.keyboard.press("Escape");
  await expect(operator.page.getByRole("dialog")).toHaveCount(0);
  const text = display.getByTestId("display-text");

  await operator.page.keyboard.press("ArrowRight");
  await expect(text).toHaveText("እንኳን ደህና መጡ");
  // The song item holds only the chorus.
  await operator.page.keyboard.press("ArrowRight");
  await expect(text).toContainText(CHORUS);
  await expect(text).not.toContainText(V1);
  // Scripture shows its reference under the text.
  await operator.page.keyboard.press("ArrowRight");
  await expect(text).toContainText("የማሳያ ጥቅስ ጽሑፍ");
  await expect(text).toContainText("መዝሙር 23:1");
  // Blank: background only.
  await operator.page.keyboard.press("ArrowRight");
  // (The studio follows the saved language; a late request from the Amharic dashboard the
  // invitation landed on can still switch it back, so accept either.)
  await expect(operator.page.getByTestId("slide-position")).toHaveText(
    /^(Slide 1 of 1|ስላይድ 1 ከ1)$/,
  );
  await expect(display.locator("[data-background]")).toHaveCount(1);

  // Church-name footer, toggled on and off.
  await operator.page.keyboard.press("Home");
  await expect(display.getByTestId("display-footer")).toHaveCount(0);
  await operator.page.getByTestId("footer-toggle").click();
  await expect(display.getByTestId("display-footer")).toHaveText(church);
  await expect(display.getByTestId("display-footer").getByTestId("cross-mark")).toHaveCount(1);
  await operator.page.getByTestId("footer-toggle").click();
  await expect(display.getByTestId("display-footer")).toHaveCount(0);

  // Logo screen: the cross and the church name.
  await operator.page.getByTestId("toggle-logo").click();
  await expect(display.getByTestId("display-logo")).toContainText(church);
  await expect(display.getByTestId("display-logo").getByTestId("cross-mark")).toHaveCount(1);

  // Someone outside the church can't see the service at all.
  const outsider = await newUserPage(browser);
  // (Signed-in pages stream behind a loading screen, so the status is sent before the
  // page decides it's not found; what matters is that nothing of the service is shown.)
  await outsider.page.goto(`/en/services/${serviceId}`);
  await expect(outsider.page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(outsider.page.getByTestId("planner")).toHaveCount(0);
  await expect(outsider.page.getByText("Sunday worship")).toHaveCount(0);
  await outsider.page.goto(`/studio/${serviceId}`);
  await expect(outsider.page.getByText("Page not found")).toBeVisible();
  await expect(outsider.page.getByTestId("studio")).toHaveCount(0);

  await operator.context.close();
  await outsider.context.close();
});

test("copy last Sunday, and a conflict warning when two people edit at once", async ({
  page,
  browser,
}) => {
  const leader = await createConfirmedUser("ሙከራ መሪ");
  await signInEnglish(page, leader.email, leader.password);
  await createChurch(page, `Copy Church ${Date.now()}`);
  const plannerUrl = await buildService(page);

  // Copy: a new draft with the same items.
  await page.goto("/en/services");
  await page.getByTestId("service-row").getByRole("button", { name: "Copy" }).click();
  await page.getByTestId("copy-date").fill("2026-12-13");
  await page.getByTestId("copy-confirm").click();
  await expect(page).toHaveURL(/\/en\/services\/[0-9a-f-]{36}$/);
  expect(page.url()).not.toBe(plannerUrl);
  await expect(page.getByTestId("service-date")).toHaveValue("2026-12-13");
  await expect(page.getByTestId("service-status")).toHaveText("Draft");
  await expect(page.getByTestId("service-item")).toHaveCount(4);

  // Two tabs of the same service: the second save is warned, then may overwrite.
  const second = await page.context().newPage();
  await second.goto(plannerUrl);
  await page.goto(plannerUrl);
  await page.getByTestId("service-title").fill("Sunday worship (first tab)");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await second.getByTestId("service-title").fill("Sunday worship (second tab)");
  await expect(second.getByTestId("save-status")).toHaveAttribute("data-status", "conflict");
  await second.getByTestId("conflict-overwrite").click();
  await expect(second.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(page.getByTestId("service-title")).toHaveValue("Sunday worship (second tab)");
  void browser;
});
