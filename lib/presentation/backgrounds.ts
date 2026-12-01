/**
 * Built-in backgrounds (Spec §9.7): original, generated with CSS gradients or a light canvas
 * particle layer — no image or video files, nothing to license, and they work offline.
 */
import type { MotionConfig } from "./motion";

export const BACKGROUND_CATEGORIES = [
  "motion",
  "heavenly",
  "blue",
  "gold",
  "purple",
  "water",
  "clouds",
  "nature",
  "particles",
  "minimal",
] as const;
export type BackgroundCategory = (typeof BACKGROUND_CATEGORIES)[number];

export interface ParticleConfig {
  colors: string[];
  count: number;
  /** Radius range in reference px. */
  size: [number, number];
  /** Drift speed in reference px per second at speed 1. */
  drift: number;
  twinkle: boolean;
  glow: number;
}

export type { MotionConfig };

export interface BuiltInBackground {
  id: string;
  category: BackgroundCategory;
  nameAm: string;
  nameEn: string;
  /** CSS `background` value. */
  css: string;
  /** Slowly pans an oversized gradient (seconds per cycle at speed 1). */
  pan?: number;
  particles?: ParticleConfig;
  /** A moving background drawn as a seamless loop (like a short repeating video). */
  motion?: MotionConfig;
  /** True when the background is light (themes should use dark text). */
  light?: boolean;
}

export const BACKGROUNDS: BuiltInBackground[] = [
  {
    id: "heavenly-dawn",
    category: "heavenly",
    nameAm: "የሰማይ ንጋት",
    nameEn: "Heavenly dawn",
    css: "radial-gradient(ellipse 80% 60% at 50% 0%, #fff6d6 0%, #f2c86b 18%, rgba(46,64,140,0.9) 55%, #0b1030 100%)",
  },
  {
    id: "light-rays",
    category: "heavenly",
    nameAm: "የብርሃን ጨረር",
    nameEn: "Light rays",
    css: "radial-gradient(circle at 50% -10%, rgba(255,244,214,0.85) 0%, rgba(255,244,214,0) 45%), repeating-conic-gradient(from 180deg at 50% -10%, rgba(255,240,200,0.10) 0deg 6deg, rgba(255,240,200,0) 6deg 14deg), linear-gradient(180deg, #24346e 0%, #0a0f26 100%)",
  },
  {
    id: "midnight-blue",
    category: "blue",
    nameAm: "የእኩለ ሌሊት ሰማያዊ",
    nameEn: "Midnight blue",
    css: "radial-gradient(ellipse at 50% 40%, #1b2a5c 0%, #0b1020 70%, #05070f 100%)",
  },
  {
    id: "deep-ocean",
    category: "blue",
    nameAm: "ጥልቅ ውቅያኖስ",
    nameEn: "Deep ocean",
    css: "linear-gradient(160deg, #0b2a4a 0%, #0f4c6e 45%, #08223a 100%)",
  },
  {
    id: "golden-hour",
    category: "gold",
    nameAm: "ወርቃማ ሰዓት",
    nameEn: "Golden hour",
    css: "radial-gradient(ellipse at 50% 110%, #f6b94a 0%, #b5651d 35%, #3d1d0c 75%, #1a0d07 100%)",
  },
  {
    id: "gold-dust",
    category: "gold",
    nameAm: "የወርቅ ብናኝ",
    nameEn: "Gold dust",
    css: "radial-gradient(ellipse at 50% 50%, #2b1c0b 0%, #120b05 100%)",
    particles: {
      colors: ["#f5d27a", "#e8b64a", "#fff1c2"],
      count: 90,
      size: [1, 3.5],
      drift: 14,
      twinkle: true,
      glow: 8,
    },
  },
  {
    id: "royal-purple",
    category: "purple",
    nameAm: "የንጉሥ ሐምራዊ",
    nameEn: "Royal purple",
    css: "linear-gradient(145deg, #2a0f4d 0%, #4b1d7a 50%, #1a0b33 100%)",
  },
  {
    id: "violet-aurora",
    category: "purple",
    nameAm: "ሐምራዊ ብርሃን",
    nameEn: "Violet aurora",
    css: "linear-gradient(120deg, #1d0b3a, #4b2a9b, #7b3fa8, #2c6ea8, #1d0b3a)",
    pan: 40,
  },
  {
    id: "still-water",
    category: "water",
    nameAm: "ጸጥ ያለ ውሃ",
    nameEn: "Still water",
    css: "radial-gradient(ellipse 120% 40% at 50% 100%, rgba(120,200,230,0.35) 0%, rgba(120,200,230,0) 60%), linear-gradient(180deg, #0c2f4a 0%, #135a78 60%, #0b2b40 100%)",
  },
  {
    id: "flowing-river",
    category: "water",
    nameAm: "የሚፈስ ወንዝ",
    nameEn: "Flowing river",
    css: "linear-gradient(100deg, #06324a, #0d6b8a, #12808f, #0a4f6e, #06324a)",
    pan: 30,
  },
  {
    id: "soft-clouds",
    category: "clouds",
    nameAm: "ለስላሳ ደመና",
    nameEn: "Soft clouds",
    css: "radial-gradient(ellipse 35% 22% at 20% 30%, rgba(255,255,255,0.9), rgba(255,255,255,0)), radial-gradient(ellipse 40% 25% at 75% 25%, rgba(255,255,255,0.85), rgba(255,255,255,0)), radial-gradient(ellipse 50% 30% at 50% 80%, rgba(255,255,255,0.7), rgba(255,255,255,0)), linear-gradient(180deg, #9ccbf0 0%, #d6ecfb 100%)",
    light: true,
  },
  {
    id: "evening-sky",
    category: "clouds",
    nameAm: "የምሽት ሰማይ",
    nameEn: "Evening sky",
    css: "linear-gradient(180deg, #1b1446 0%, #5a2a6e 40%, #c2566a 72%, #f0a35e 100%)",
  },
  {
    id: "forest-mist",
    category: "nature",
    nameAm: "የጫካ ጭጋግ",
    nameEn: "Forest mist",
    css: "radial-gradient(ellipse at 50% 20%, rgba(200,230,210,0.25) 0%, rgba(200,230,210,0) 50%), linear-gradient(180deg, #1d3b2c 0%, #12281e 60%, #0a170f 100%)",
  },
  {
    id: "olive-morning",
    category: "nature",
    nameAm: "የወይራ ጠዋት",
    nameEn: "Olive morning",
    css: "linear-gradient(160deg, #3d4a24 0%, #5f6b35 45%, #2a3218 100%)",
  },
  {
    id: "starfield",
    category: "particles",
    nameAm: "ከዋክብት",
    nameEn: "Starfield",
    css: "radial-gradient(ellipse at 50% 30%, #141c3d 0%, #050812 100%)",
    particles: {
      colors: ["#ffffff", "#cfd8ff", "#fff2cc"],
      count: 160,
      size: [0.6, 2.2],
      drift: 4,
      twinkle: true,
      glow: 4,
    },
  },
  {
    id: "bokeh",
    category: "particles",
    nameAm: "የብርሃን ክብ",
    nameEn: "Bokeh lights",
    css: "linear-gradient(160deg, #120d2b 0%, #1d1240 100%)",
    particles: {
      colors: ["rgba(140,120,255,0.35)", "rgba(255,190,120,0.3)", "rgba(120,200,255,0.3)"],
      count: 28,
      size: [30, 90],
      drift: 10,
      twinkle: false,
      glow: 0,
    },
  },
  {
    id: "black",
    category: "minimal",
    nameAm: "ጥቁር",
    nameEn: "Black",
    css: "#000000",
  },
  {
    id: "charcoal",
    category: "minimal",
    nameAm: "ከሰል",
    nameEn: "Charcoal",
    css: "radial-gradient(ellipse at 50% 50%, #23262d 0%, #121418 100%)",
  },
  {
    id: "navy",
    category: "minimal",
    nameAm: "ጥቁር ሰማያዊ",
    nameEn: "Navy",
    css: "#0b1020",
  },
  // Moving backgrounds (owner request, session 8): seamless loops drawn in code.
  {
    id: "aurora-flow",
    category: "motion",
    nameAm: "የሚፈስ የሰማይ ብርሃን",
    nameEn: "Flowing aurora",
    css: "radial-gradient(ellipse at 50% 20%, #1b2a5c 0%, #0a0f26 70%, #05070f 100%)",
    motion: {
      kind: "aurora",
      colors: ["rgba(90,220,200,0.55)", "rgba(150,110,255,0.5)", "rgba(80,160,255,0.45)"],
      period: 18,
    },
  },
  {
    id: "moving-rays",
    category: "motion",
    nameAm: "የሚንቀሳቀስ የብርሃን ጨረር",
    nameEn: "Moving light rays",
    css: "linear-gradient(180deg, #2a3570 0%, #121a3f 55%, #070a1a 100%)",
    motion: {
      kind: "rays",
      colors: ["rgba(255,236,190,0.55)", "rgba(255,214,150,0.45)", "rgba(220,230,255,0.4)"],
      period: 16,
    },
  },
  {
    id: "gentle-waves",
    category: "motion",
    nameAm: "የሚያማምሩ ሞገዶች",
    nameEn: "Gentle waves",
    css: "linear-gradient(180deg, #123c6b 0%, #0b2547 50%, #06152b 100%)",
    motion: {
      kind: "waves",
      colors: [
        "rgba(70,150,220,0.35)",
        "rgba(40,110,190,0.45)",
        "rgba(20,70,140,0.6)",
        "rgba(10,40,90,0.75)",
      ],
      period: 14,
    },
  },
  {
    id: "drifting-clouds",
    category: "motion",
    nameAm: "የሚጓዙ ደመናዎች",
    nameEn: "Drifting clouds",
    css: "linear-gradient(180deg, #3d6aa8 0%, #6f97c9 55%, #a9c3e0 100%)",
    motion: {
      kind: "clouds",
      colors: ["rgba(255,255,255,0.35)", "rgba(240,245,255,0.28)", "rgba(255,250,240,0.3)"],
      period: 40,
    },
  },
  {
    id: "rising-light",
    category: "motion",
    nameAm: "ወደ ላይ የሚወጣ ብርሃን",
    nameEn: "Rising light",
    css: "radial-gradient(ellipse at 50% 110%, #5a3410 0%, #24160c 45%, #0c0805 100%)",
    motion: {
      kind: "embers",
      colors: ["rgba(255,210,120,0.9)", "rgba(255,180,90,0.85)", "rgba(255,240,200,0.9)"],
      period: 20,
    },
  },
  {
    id: "silk-flow",
    category: "motion",
    nameAm: "የሐር ፍሰት",
    nameEn: "Flowing silk",
    css: "linear-gradient(135deg, #1a1030 0%, #120c22 50%, #0a0814 100%)",
    motion: {
      kind: "silk",
      colors: ["rgba(190,120,255,0.35)", "rgba(255,170,120,0.28)", "rgba(120,180,255,0.3)"],
      period: 22,
    },
  },
];

const BY_ID = new Map(BACKGROUNDS.map((b) => [b.id, b]));

/** The background for an id; unknown ids fall back to plain black (never fail on stage). */
export function backgroundById(id: string): BuiltInBackground {
  return BY_ID.get(id) ?? BY_ID.get("black")!;
}
