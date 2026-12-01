import { randomBytes } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { waitForEmailLink } from "./mailpit";

const CONFIRM_LINK = /http:\/\/localhost:3000\/auth\/confirm\?token_hash=[^"\s<]+/;
const RESET_LINK =
  /http:\/\/localhost:3000\/auth\/confirm\?token_hash=[^"\s<]+type=recovery[^"\s<]*/;

function newUser() {
  const id = randomBytes(4).toString("hex");
  return { name: `ሙከራ Tester ${id}`, email: `e2e-${id}@example.test`, password: `Selam-${id}9` };
}

async function signIn(page: Page, locale: "am" | "en", email: string, password: string) {
  await page.goto(`/${locale}/login`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('form button[type="submit"]').click();
}

async function signOut(page: Page) {
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem").last().click();
  await expect(page).toHaveURL(/\/login\?notice=signedOut$/);
}

test("defaults to Amharic even when the browser prefers English", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/am$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "am");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("የኢትዮጵያ ወንጌል መዝሙሮች፣ በውበት የቀረቡ");
});

test("guests can switch the landing page to English and back", async ({ page }) => {
  await page.goto("/am");
  await page.getByTestId("language-switcher").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Ethiopian Gospel lyrics, beautifully presented",
  );
  // The choice sticks: the bare domain now opens in English.
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
  await page.getByTestId("language-switcher").click();
  await page.getByRole("menuitemradio", { name: "አማርኛ" }).click();
  await expect(page).toHaveURL(/\/am$/);
});

test("guests are sent to sign in and back after", async ({ page }) => {
  await page.goto("/en/settings");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fsettings$/);
});

test("sign up → verify email → sign in → switch language → empty dashboard", async ({ page }) => {
  const user = newUser();

  // Register (Amharic UI by default).
  await page.goto("/am/register");
  await page.locator("#displayName").fill(user.name);
  await page.locator("#email").fill(user.email);
  await page.locator("#password").fill(user.password);
  await page.getByRole("button", { name: "መለያ ፍጠር" }).click();
  await expect(page).toHaveURL(/\/am\/verify\?email=/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ኢሜይልዎን ይመልከቱ");

  // Signing in before verifying is refused.
  await signIn(page, "am", user.email, user.password);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("ኢሜይልዎን ያረጋግጡ");

  // Verify via the link in the confirmation email.
  const link = await waitForEmailLink(user.email, CONFIRM_LINK);
  await page.goto(link);
  await expect(page).toHaveURL(/\/am\/dashboard\?notice=confirmed$/);
  await expect(page.getByTestId("dashboard-heading")).toHaveText(`እንኳን ደህና መጡ፣ ${user.name}`);

  // Sign out, then sign in properly.
  await signOut(page);
  await signIn(page, "am", user.email, "wrong-password-1");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "ኢሜይሉ ወይም የይለፍ ቃሉ ትክክል አይደለም።",
  );
  await signIn(page, "am", user.email, user.password);
  await expect(page).toHaveURL(/\/am\/dashboard$/);

  // The empty dashboard shows the personal workspace and an empty state with an action.
  await expect(page.getByText("የሥራ ቦታ፦ የግል የሥራ ቦታ")).toBeVisible();
  await expect(page.getByRole("heading", { name: "እስካሁን ምንም የለም" })).toBeVisible();
  await expect(page.getByRole("link", { name: "መገለጫዎን ያዘጋጁ" })).toHaveAttribute(
    "href",
    "/am/settings",
  );

  // Switch language to English.
  await page.getByTestId("language-switcher").click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByTestId("dashboard-heading")).toHaveText(`Welcome, ${user.name}`);
  await expect(page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();

  // The choice is saved to the profile: a fresh sign-in lands in English.
  await signOut(page);
  await page.context().clearCookies();
  await signIn(page, "am", user.email, user.password);
  await expect(page).toHaveURL(/\/en\/dashboard$/);
});

test("forgot password → reset link → new password works", async ({ page }) => {
  const user = newUser();
  await page.goto("/en/register");
  await page.locator("#displayName").fill(user.name);
  await page.locator("#email").fill(user.email);
  await page.locator("#password").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.goto(await waitForEmailLink(user.email, CONFIRM_LINK));
  await expect(page).toHaveURL(/\/en\/dashboard/);
  await signOut(page);

  await page.goto("/en/forgot-password");
  await page.locator("#email").fill(user.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "reset link is on its way",
  );

  await page.goto(await waitForEmailLink(user.email, RESET_LINK));
  await expect(page).toHaveURL(/\/en\/reset-password$/);
  const newPassword = `${user.password}x2`;
  await page.locator("#password").fill(newPassword);
  await page.locator("#confirmPassword").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/en\/dashboard\?notice=passwordUpdated$/);

  await signOut(page);
  await signIn(page, "en", user.email, newPassword);
  await expect(page).toHaveURL(/\/en\/dashboard$/);
});
