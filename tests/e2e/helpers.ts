import { randomBytes } from "node:crypto";

import { expect, type Page } from "@playwright/test";

/** Creates a confirmed user through the local Auth admin API (skips the email step). */
export async function createConfirmedUser(name = "ሙከራ ተጠቃሚ") {
  const id = randomBytes(4).toString("hex");
  const email = `e2e-songs-${id}@example.test`;
  const password = `Selam-${id}9`;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SECRET_KEY!;
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    }),
  });
  if (!res.ok) throw new Error(`createUser failed: ${res.status} ${await res.text()}`);
  return { email, password, name };
}

export async function signIn(
  page: Page,
  email: string,
  password: string,
  locale: "am" | "en" = "am",
) {
  await page.goto(`/${locale}/login`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/dashboard`));
}
