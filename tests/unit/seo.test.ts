import { afterEach, describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import {
  describeLines,
  homeStructuredData,
  jsonLd,
  keywordList,
  localeAlternates,
  ogImage,
  siteUrl,
} from "@/lib/seo";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("site address", () => {
  it("uses NEXT_PUBLIC_SITE_URL without a trailing slash", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://mezmur23.com/");
    expect(siteUrl()).toBe("https://mezmur23.com");
  });

  it("falls back to localhost when it isn't set", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});

describe("canonical and language links", () => {
  it("points the homepage at its own language and lists every language", () => {
    expect(localeAlternates("en")).toEqual({
      canonical: "/en",
      languages: { am: "/am", en: "/en", "x-default": "/am" },
    });
  });

  it("keeps the path after the locale, with or without a leading slash", () => {
    const withSlash = localeAlternates("am", "/library");
    expect(withSlash.canonical).toBe("/am/library");
    expect(withSlash.languages).toEqual({
      am: "/am/library",
      en: "/en/library",
      "x-default": "/am/library",
    });
    expect(localeAlternates("en", "songs/abc").canonical).toBe("/en/songs/abc");
  });
});

describe("share image", () => {
  it("is the 1200×630 picture for the page's language", () => {
    expect(ogImage("am", "Mezmur")).toEqual({
      url: "/og/mezmur-am.png",
      width: 1200,
      height: 630,
      alt: "Mezmur",
      type: "image/png",
    });
  });
});

describe("keywords", () => {
  it("splits, trims and removes duplicates and blanks", () => {
    expect(keywordList(" mezmur, መዝሙር ,, mezmur, Amharic lyrics ")).toEqual([
      "mezmur",
      "መዝሙር",
      "Amharic lyrics",
    ]);
  });
});

describe("descriptions from lyrics", () => {
  it("joins short lines as they are", () => {
    expect(describeLines(["ስምህ ለዘላለም ይባረክ", "  ", "ክብርህ  በምድር ሁሉ ይሁን"])).toBe(
      "ስምህ ለዘላለም ይባረክ / ክብርህ በምድር ሁሉ ይሁን",
    );
  });

  it("cuts long text at a word boundary and ends with an ellipsis", () => {
    const line = "ሰላም ".repeat(60).trim();
    const text = describeLines([line], 50);
    expect(text.length).toBeLessThanOrEqual(50);
    expect(text.endsWith("…")).toBe(true);
    expect(text).not.toMatch(/\s…$/);
    expect(
      text
        .slice(0, -1)
        .split(" ")
        .every((w) => w === "ሰላም"),
    ).toBe(true);
  });

  it("doesn't leave a dangling separator before the ellipsis", () => {
    const text = describeLines(["ሀሌሉያ ሀሌሉያ ሀሌሉያ", "ለአምላካችን ክብር ይሁን ለዘላለም"], 24);
    expect(text).not.toMatch(/[/፣።\s]…$/u);
  });
});

describe("structured data", () => {
  it("can't be broken out of its <script> tag", () => {
    const out = jsonLd({ name: "</script><script>alert(1)</script> & more" });
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(out).not.toContain("&");
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script> & more" });
  });

  it("describes the site, its search box and the FAQ", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://mezmur23.com");
    const data = homeStructuredData({
      locale: "en",
      description: "Lyrics",
      faq: [{ question: "Is it free?", answer: "Yes." }],
    });
    const byType = Object.fromEntries(data["@graph"].map((node) => [node["@type"], node]));
    expect(Object.keys(byType).sort()).toEqual([
      "FAQPage",
      "Organization",
      "WebApplication",
      "WebSite",
    ]);
    expect(byType.Organization).toMatchObject({
      url: "https://mezmur23.com",
      logo: "https://mezmur23.com/icons/icon-512.png",
    });
    expect(byType.WebSite).toMatchObject({
      potentialAction: {
        target: { urlTemplate: "https://mezmur23.com/en/library?q={search_term_string}" },
        "query-input": "required name=search_term_string",
      },
    });
    expect(byType.FAQPage).toMatchObject({
      inLanguage: "en",
      mainEntity: [
        {
          "@type": "Question",
          name: "Is it free?",
          acceptedAnswer: { "@type": "Answer", text: "Yes." },
        },
      ],
    });
  });
});

describe("robots.txt", () => {
  it("lets search engines in, keeps private areas out and names the sitemap", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://mezmur23.com");
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rules?.allow).toBe("/");
    const disallow = [rules?.disallow ?? []].flat();
    for (const path of [
      "/api/",
      "/studio/",
      "/display/",
      "/am/dashboard",
      "/en/settings",
      "/am/songs/*/edit",
      "/en/verses",
    ])
      expect(disallow, path).toContain(path);
    for (const open of ["/am/library", "/en/songs/", "/am", "/en"])
      expect(
        disallow.some((d) => d === open || open.startsWith(d)),
        open,
      ).toBe(false);
    expect(result.sitemap).toBe("https://mezmur23.com/sitemap.xml");
  });
});
