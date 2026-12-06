/**
 * Presenter state machine (the source of truth, Spec §9.6). Pure reducer: navigation
 * across set items, preview vs live, black/clear/logo, theme. The audience state is
 * derived from it with `toDisplayState`.
 */
import type { Slide } from "@/lib/slides/engine";

import type { DisplayState, SlideContent, SlideVerses, Theme } from "./schema";

/** A slide of a set item: lines of text, or a sermon-verse slide (`verses`). */
export interface PresenterSlide extends Slide {
  /** Reference and numbered verses (the stage lays them out as verses, not lyrics). */
  verses?: SlideVerses;
  /** The slide's own language, when it differs from the item's. */
  lang?: "am" | "en";
}

export interface PresenterItem {
  /** Unique per position in the set (a song can appear twice). */
  id: string;
  /** Empty for items that aren't songs (custom, scripture, announcement, blank, verses). */
  songId: string;
  kind?: "song" | "custom" | "scripture" | "announcement" | "blank" | "verses";
  /** The sermon verse list a "verses" item shows. */
  verseListId?: string;
  /** Shown under the text instead of the English title (e.g. a scripture reference). */
  secondary?: string | null;
  /** Added in the studio, not part of the saved service. */
  extra?: boolean;
  /** The planner chose a church theme for this item: used while it is live (Spec §9.7). */
  themeOverride?: Theme | null;
  title: string;
  titleEn: string | null;
  lang: "am" | "en";
  slides: PresenterSlide[];
}

export interface Cursor {
  item: number;
  slide: number;
}

export interface PresenterState {
  items: PresenterItem[];
  live: Cursor | null;
  /** Item whose slides are shown in the grid. */
  selectedItem: number;
  black: boolean;
  clear: boolean;
  logo: boolean;
  theme: Theme;
  logoText: string;
  logoUrl: string | null;
}

export type PresenterAction =
  | { type: "next" }
  | { type: "prev" }
  | { type: "first" }
  | { type: "last" }
  | { type: "goLive"; cursor: Cursor }
  /** Jump to slide `number` (1-based) of the live item, or of the selected item if none is live. */
  | { type: "jump"; number: number }
  | { type: "selectItem"; item: number }
  | { type: "toggleBlack" }
  | { type: "toggleClear" }
  | { type: "toggleLogo" }
  | { type: "setTheme"; theme: Theme }
  | { type: "setItems"; items: PresenterItem[] }
  /** Recover after a presenter refresh (Spec §9.6). Invalid cursors are dropped. */
  | {
      type: "restore";
      live: Cursor | null;
      selectedItem: number;
      black: boolean;
      clear: boolean;
      logo: boolean;
    };

export function initialPresenterState(
  theme: Theme,
  logoText: string,
  items: PresenterItem[] = [],
  logoUrl: string | null = null,
): PresenterState {
  return {
    items,
    live: null,
    selectedItem: 0,
    black: false,
    clear: false,
    logo: false,
    theme,
    logoText,
    logoUrl,
  };
}

const valid = (state: PresenterState, c: Cursor) =>
  c.item >= 0 &&
  c.item < state.items.length &&
  c.slide >= 0 &&
  c.slide < (state.items[c.item]?.slides.length ?? 0);

/** The slide after `from` across items (skipping items with no slides), or null at the end. */
export function nextCursor(state: PresenterState, from: Cursor | null): Cursor | null {
  if (!from) return firstSlideFrom(state, state.selectedItem, 1);
  const item = state.items[from.item];
  if (item && from.slide + 1 < item.slides.length)
    return { item: from.item, slide: from.slide + 1 };
  return firstSlideFrom(state, from.item + 1, 1);
}

export function prevCursor(state: PresenterState, from: Cursor | null): Cursor | null {
  if (!from) return null;
  if (from.slide > 0) return { item: from.item, slide: from.slide - 1 };
  for (let i = from.item - 1; i >= 0; i -= 1) {
    const count = state.items[i]?.slides.length ?? 0;
    if (count > 0) return { item: i, slide: count - 1 };
  }
  return null;
}

function firstSlideFrom(state: PresenterState, start: number, direction: 1 | -1): Cursor | null {
  for (let i = start; i >= 0 && i < state.items.length; i += direction) {
    if ((state.items[i]?.slides.length ?? 0) > 0) return { item: i, slide: 0 };
  }
  return null;
}

/** What the preview pane shows: the next slide, or the start of a newly selected item. */
export function previewCursor(state: PresenterState): Cursor | null {
  if (!state.live || state.selectedItem !== state.live.item) {
    return firstSlideFrom(state, state.selectedItem, 1)?.item === state.selectedItem
      ? { item: state.selectedItem, slide: 0 }
      : null;
  }
  return nextCursor(state, state.live);
}

function goLive(state: PresenterState, cursor: Cursor | null): PresenterState {
  if (!cursor || !valid(state, cursor)) return state;
  // Showing a slide cancels "clear" and "logo"; "black" stays until the operator lifts it.
  return { ...state, live: cursor, selectedItem: cursor.item, clear: false, logo: false };
}

export function presenterReducer(state: PresenterState, action: PresenterAction): PresenterState {
  switch (action.type) {
    case "next":
      return goLive(state, state.live ? nextCursor(state, state.live) : previewCursor(state));
    case "prev":
      return goLive(state, prevCursor(state, state.live));
    case "first": {
      const item = state.live?.item ?? state.selectedItem;
      return goLive(state, { item, slide: 0 });
    }
    case "last": {
      const item = state.live?.item ?? state.selectedItem;
      return goLive(state, { item, slide: (state.items[item]?.slides.length ?? 0) - 1 });
    }
    case "goLive":
      return goLive(state, action.cursor);
    case "jump": {
      const item = state.live?.item ?? state.selectedItem;
      return goLive(state, { item, slide: action.number - 1 });
    }
    case "selectItem":
      return action.item >= 0 && action.item < state.items.length
        ? { ...state, selectedItem: action.item }
        : state;
    case "toggleBlack":
      return { ...state, black: !state.black };
    case "toggleClear":
      return { ...state, clear: !state.clear, logo: false };
    case "toggleLogo":
      return { ...state, logo: !state.logo, clear: false };
    case "setTheme":
      return { ...state, theme: action.theme };
    case "setItems": {
      // Keep the live slide on the same item if it still exists; otherwise stop.
      const liveItemId = state.live ? state.items[state.live.item]?.id : undefined;
      const newIndex = liveItemId ? action.items.findIndex((i) => i.id === liveItemId) : -1;
      const next: PresenterState = {
        ...state,
        items: action.items,
        selectedItem: Math.min(
          Math.max(0, state.selectedItem),
          Math.max(0, action.items.length - 1),
        ),
        live: null,
      };
      if (newIndex >= 0 && state.live) {
        const slide = Math.min(state.live.slide, (action.items[newIndex]?.slides.length ?? 1) - 1);
        next.live = slide >= 0 ? { item: newIndex, slide } : null;
      }
      return next;
    }
    case "restore": {
      const live = action.live && valid(state, action.live) ? action.live : null;
      const selectedItem =
        action.selectedItem >= 0 && action.selectedItem < state.items.length
          ? action.selectedItem
          : state.selectedItem;
      return {
        ...state,
        live,
        selectedItem,
        black: action.black,
        clear: action.clear,
        logo: action.logo,
      };
    }
    default:
      return state;
  }
}

/** The theme for the item at `cursor`: its planned theme, else the studio's current one. */
export function themeFor(state: PresenterState, cursor: Cursor | null): Theme {
  return (cursor && state.items[cursor.item]?.themeOverride) || state.theme;
}

export function slideContent(state: PresenterState, cursor: Cursor | null): SlideContent | null {
  if (!cursor) return null;
  const item = state.items[cursor.item];
  const slide = item?.slides[cursor.slide];
  if (!item || !slide) return null;
  if (slide.verses)
    return {
      key: `${item.id}/${slide.id}`,
      lines: slide.lines,
      secondary: null,
      lang: slide.lang ?? item.lang,
      verses: slide.verses,
    };
  return {
    key: `${item.id}/${slide.id}`,
    lines: slide.lines,
    secondary:
      item.secondary ||
      (themeFor(state, cursor).typography.secondary === "title" ? item.titleEn : null) ||
      null,
    lang: item.lang,
  };
}

/** What the audience should see right now. */
export function toDisplayState(state: PresenterState): DisplayState {
  return {
    slide: slideContent(state, state.live),
    black: state.black,
    clear: state.clear,
    logo: state.logo,
    logoText: state.logoText,
    logoUrl: state.logoUrl,
    theme: themeFor(state, state.live),
  };
}
