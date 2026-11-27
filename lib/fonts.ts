import localFont from "next/font/local";

/**
 * Self-hosted fonts (OFL, files in assets/fonts). Unicode ranges let the browser skip
 * the Ethiopic files on Latin-only pages and vice versa.
 */
export const inter = localFont({
  src: "../assets/fonts/Inter-Latin-Variable.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    },
  ],
});

// next/font options must be literals, so the Ethiopic unicode-range is repeated below.
export const notoSansEthiopic = localFont({
  src: "../assets/fonts/NotoSansEthiopic-Ethiopic-Variable.woff2",
  variable: "--font-noto-sans-ethiopic",
  weight: "100 900",
  display: "swap",
  declarations: [
    { prop: "unicode-range", value: "U+030E,U+1200-1399,U+2D80-2DDE,U+AB01-AB2E,U+1E7E0-1E7FE" },
  ],
});

export const notoSerifEthiopic = localFont({
  src: "../assets/fonts/NotoSerifEthiopic-Ethiopic-Variable.woff2",
  variable: "--font-noto-serif-ethiopic",
  weight: "100 900",
  display: "swap",
  preload: false,
  declarations: [
    { prop: "unicode-range", value: "U+030E,U+1200-1399,U+2D80-2DDE,U+AB01-AB2E,U+1E7E0-1E7FE" },
  ],
});

export const fontVariables = [
  inter.variable,
  notoSansEthiopic.variable,
  notoSerifEthiopic.variable,
].join(" ");
