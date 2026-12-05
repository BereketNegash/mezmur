#!/usr/bin/env node
/**
 * `pnpm og:images` — draws the link-preview images (Open Graph, 1200×630) shown when someone
 * shares mezmur23.com on Facebook, Telegram, WhatsApp, X… → public/og/mezmur-{am,en}.png.
 *
 * Rendered with the app's own fonts in headless Chromium (Playwright, already a dev tool),
 * so Ethiopic text looks exactly like the site. Re-run after changing the wording below.
 */
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "@playwright/test";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public", "og");

const COPY = {
  am: {
    title: "የኢትዮጵያ ወንጌል መዝሙሮች፣",
    highlight: "በውበት የቀረቡ",
    body: "ይፈልጉ · ያዘጋጁ · በፕሮጀክተር ያቅርቡ — ያለ ኢንተርኔትም",
  },
  en: {
    title: "Ethiopian Gospel lyrics,",
    highlight: "beautifully presented",
    body: "Find · Plan · Present — even offline",
  },
};

const font = async (file) =>
  `data:font/woff2;base64,${(await readFile(path.join(root, "assets", "fonts", file))).toString("base64")}`;

const cross = (size, id) => `
  <svg width="${size}" height="${size}" viewBox="0 0 24 24">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff3cf"/><stop offset="45%" stop-color="#e9c46a"/><stop offset="100%" stop-color="#b8862f"/>
    </linearGradient></defs>
    <rect x="10.6" y="2" width="2.8" height="20" rx="1.4" fill="url(#${id})"/>
    <rect x="5" y="7" width="14" height="2.8" rx="1.4" fill="url(#${id})"/>
  </svg>`;

function html(locale, fonts) {
  const c = COPY[locale];
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><style>
    @font-face { font-family: Inter; src: url(${fonts.inter}) format("woff2"); font-weight: 100 900; }
    @font-face { font-family: NotoEthiopic; src: url(${fonts.ethiopic}) format("woff2"); font-weight: 100 900; }
    * { margin: 0; box-sizing: border-box; }
    body { width: 1200px; height: 630px; overflow: hidden; font-family: Inter, NotoEthiopic, sans-serif; color: #e9edf6;
      background:
        radial-gradient(55% 60% at 8% 0%, rgb(91 91 214 / .55), transparent 70%),
        radial-gradient(45% 55% at 95% 30%, rgb(139 92 246 / .38), transparent 70%),
        radial-gradient(35% 40% at 75% 100%, rgb(216 180 90 / .2), transparent 70%),
        #0b1020; }
    .grid { position: absolute; inset: 0; background-image: linear-gradient(rgb(255 255 255 / .04) 1px, transparent 1px),
      linear-gradient(90deg, rgb(255 255 255 / .04) 1px, transparent 1px); background-size: 56px 56px;
      mask-image: radial-gradient(ellipse 90% 80% at 30% 0%, black 30%, transparent 80%); }
    .wrap { position: relative; display: flex; height: 100%; padding: 64px 72px; gap: 48px; align-items: center; }
    .left { flex: 1.15; display: flex; flex-direction: column; gap: 26px; }
    .brand { display: flex; align-items: center; gap: 16px; }
    .mark { width: 64px; height: 64px; border-radius: 16px; background: #5b5bd6; display: grid; place-items: center; box-shadow: 0 10px 30px rgb(91 91 214 / .45); }
    .name { font-size: 44px; font-weight: 700; }
    .latin { font-size: 26px; color: #8f9ab2; font-weight: 600; }
    h1 { font-size: ${locale === "am" ? 54 : 58}px; line-height: ${locale === "am" ? 1.38 : 1.12}; font-weight: 800; letter-spacing: -0.01em; }
    .hl { background: linear-gradient(92deg, #bfc1ff, #c9adff 45%, #ecc979); -webkit-background-clip: text; color: transparent; }
    p { font-size: 26px; color: #b9c2d6; line-height: 1.5; }
    .url { margin-top: 8px; font-size: 22px; color: #d8b45a; font-weight: 600; letter-spacing: .02em; }
    .screen { flex: 1; aspect-ratio: 16/9; border-radius: 18px; position: relative; overflow: hidden;
      background: linear-gradient(125deg, #17183f, #33286a 35%, #123a5c 70%, #1d1a4a);
      box-shadow: 0 30px 80px rgb(0 0 0 / .6), 0 0 0 1px rgb(255 255 255 / .15); display: grid; place-items: center; text-align: center; }
    .screen::before { content: ""; position: absolute; inset: 0; background: radial-gradient(60% 80% at 50% -10%, rgb(255 236 190 / .25), transparent 60%); }
    .lyrics { position: relative; font-family: NotoEthiopic, Inter, sans-serif; font-size: 27px; line-height: 1.5; font-weight: 600; color: #fff; text-shadow: 0 2px 16px rgb(0 0 0 / .5); }
    .sub { display: block; margin-top: 8px; font-family: Inter, sans-serif; font-size: 14px; color: rgb(255 255 255 / .75); font-weight: 500; }
    .church { position: absolute; bottom: 14px; left: 0; right: 0; display: flex; justify-content: center; align-items: center; gap: 6px; font-size: 12px; color: rgb(255 255 255 / .7); }
  </style></head><body><div class="grid"></div><div class="wrap">
    <div class="left">
      <div class="brand"><div class="mark">${cross(40, "w").replace(/url\(#w\)/g, "#fff")}</div>
        <span class="name" lang="am">መዝሙር</span><span class="latin">Mezmur</span></div>
      <h1>${c.title}<br><span class="hl">${c.highlight}</span></h1>
      <p>${c.body}</p>
      <div class="url">mezmur23.com</div>
    </div>
    <div class="screen"><div class="lyrics" lang="am">ስምህ ለዘላለም ይባረክ<br>ክብርህ በምድር ሁሉ ይሁን
      <span class="sub" lang="en">May your name be blessed forever</span></div>
      <div class="church">${cross(13, "g")} ${locale === "am" ? "የቤተ ክርስቲያንዎ ስም" : "Your church name"}</div></div>
  </div></body></html>`;
}

const fonts = {
  inter: await font("Inter-Latin-Variable.woff2"),
  ethiopic: await font("NotoSansEthiopic-Ethiopic-Variable.woff2"),
};
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  for (const locale of Object.keys(COPY)) {
    await page.setContent(html(locale, fonts), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(out, `mezmur-${locale}.png`);
    await page.screenshot({ path: file, type: "png" });
    console.log(`✔ ${path.relative(root, file)}`);
  }
} finally {
  await browser.close();
}
