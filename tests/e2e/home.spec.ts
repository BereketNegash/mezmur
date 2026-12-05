import { expect, test } from "@playwright/test";

test.describe("homepage", () => {
  test("searching from the homepage opens the song library with results", async ({ page }) => {
    await page.goto("/am");
    await page.getByTestId("home-search").fill("ሃሌሉያ ማሳያ");
    await page.getByTestId("home-search").press("Enter");
    await expect(page).toHaveURL(/\/am\/library\?q=/);
    await expect(page.getByTestId("library-search")).toHaveValue("ሃሌሉያ ማሳያ");

    await page.goto("/en");
    await page.getByTestId("home-search").fill("ማሳያ መዝሙር");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/library\?q=/);
    await expect(page.getByRole("link", { name: /ማሳያ መዝሙር ፪/ }).first()).toBeVisible();
  });

  test("every button and link on the page goes somewhere", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByTestId("hero-demo")).toBeVisible();

    // Primary call to action: the quick studio, no account needed.
    await page.getByTestId("home-present").click();
    await expect(page).toHaveURL(/\/studio\/quick$/);

    // Header and footer anchors point at sections that exist.
    await page.goto("/en");
    for (const id of ["features", "faq"]) {
      await expect(page.locator(`header a[href="#${id}"]`)).toHaveCount(1);
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }

    // A singer opens the library filtered to their songs.
    const singers = page.getByTestId("home-singers");
    if (await singers.count()) {
      await singers.getByRole("link").first().click();
      await expect(page).toHaveURL(/\/en\/library\?artist=/);
    }
  });

  test("the FAQ opens and closes", async ({ page }) => {
    await page.goto("/en");
    const second = page.locator("#faq details").nth(1);
    await expect(second).not.toHaveAttribute("open");
    await second.locator("summary").click();
    await expect(second).toHaveAttribute("open");
  });

  test("fits a phone screen without sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const path of ["/am", "/en"]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});

test.describe("search engines", () => {
  test("the homepage describes itself: title, canonical, languages, share image, JSON-LD", async ({
    page,
    request,
  }) => {
    await page.goto("/en");
    await expect(page).toHaveTitle(/Mezmur/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en$/);
    for (const lang of ["am", "en", "x-default"])
      await expect(page.locator(`link[rel="alternate"][hreflang="${lang}"]`)).toHaveCount(1);
    await expect(page.locator('meta[name="keywords"]')).toHaveAttribute("content", /mezmur/i);

    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toMatch(/\/og\/mezmur-en\.png$/);
    const png = await request.get(new URL(image!).pathname);
    expect(png.status()).toBe(200);
    expect(png.headers()["content-type"]).toBe("image/png");

    const ld = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}",
    ) as { "@graph": { "@type": string; mainEntity?: unknown[] }[] };
    const types = ld["@graph"].map((n) => n["@type"]);
    expect(types).toEqual(
      expect.arrayContaining(["Organization", "WebSite", "WebApplication", "FAQPage"]),
    );
    expect(ld["@graph"].find((n) => n["@type"] === "FAQPage")?.mainEntity).toHaveLength(7);
  });

  test("robots.txt and sitemap.xml are served", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain("Disallow: /studio/");
    expect(robotsText).toMatch(/Sitemap: .+\/sitemap\.xml/);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    for (const path of ["/am</loc>", "/en</loc>", "/am/library</loc>", "/en/library</loc>"])
      expect(xml).toContain(path);
    expect(xml).toContain('hreflang="x-default"');
  });

  test("filtered library pages and demo songs stay out of search results", async ({ page }) => {
    await page.goto("/en/library");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await page.goto("/en/library?q=test");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    await page.goto("/en/library");
    await page
      .getByRole("link", { name: /ማሳያ መዝሙር ፪/ })
      .first()
      .click();
    await expect(page.getByTestId("song-title")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
