"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  LogOutIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import { Brand } from "@/components/layout/brand";
import { Stage } from "@/components/presentation/stage";
import { Button, IconButton } from "@/components/ui/button";
import { readJson, writeJson } from "@/lib/presentation/channel";
import { commandForKey } from "@/lib/presentation/keyboard";
import {
  initialPresenterState,
  presenterReducer,
  previewCursor,
  slideContent,
  toDisplayState,
  type Cursor,
  type PresenterItem,
} from "@/lib/presentation/presenter";
import { themeSchema, type DisplayState, type Theme } from "@/lib/presentation/schema";
import { DEFAULT_THEME } from "@/lib/presentation/themes";
import { buildSlides, DEFAULT_SLIDE_SETTINGS } from "@/lib/slides/engine";
import { moveItem } from "@/lib/songs/arrangement";
import { loadSongsForPresentation, type PresentationSong } from "@/lib/studio/actions";
import { cn } from "@/lib/utils";

import { AppearancePanel } from "./appearance-panel";
import { DisplayButton } from "./display-button";
import { SetPanel } from "./set-panel";
import { SlideGrid } from "./slide-grid";
import { usePresentationSync } from "./use-presentation-sync";

interface SetEntry {
  id: string;
  songId: string;
}

interface SavedLive {
  live: Cursor | null;
  selectedItem: number;
  black: boolean;
  clear: boolean;
  logo: boolean;
}

const keys = {
  set: (org: string) => `mezmur.studio.set.${org}`,
  theme: (org: string) => `mezmur.studio.theme.${org}`,
  lines: (org: string) => `mezmur.studio.lines.${org}`,
  songs: (org: string) => `mezmur.studio.songs.${org}`,
  session: "mezmur.studio.session",
  live: (session: string) => `mezmur.studio.live.${session}`,
};

const randomSession = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 16);

export function Studio({
  workspace,
  addSongId,
}: {
  workspace: { id: string; name: string; logoText: string; canEdit: boolean };
  addSongId: string | null;
}) {
  const t = useTranslations("studio");
  const locale = useLocale();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState("");
  const [entries, setEntries] = useState<SetEntry[]>([]);
  const [songs, setSongs] = useState<Record<string, PresentationSong>>({});
  const [linesPerSlide, setLinesPerSlide] = useState(DEFAULT_SLIDE_SETTINGS.maxLinesPerSlide);
  const [panelOpen, setPanelOpen] = useState(true);
  const [jump, setJump] = useState("");
  const [state, dispatch] = useReducer(presenterReducer, undefined, () =>
    initialPresenterState(DEFAULT_THEME, workspace.logoText),
  );
  const pendingRestore = useRef<SavedLive | null>(null);

  // Restore the set, appearance and (after a refresh) the live position.
  useEffect(() => {
    let id = "";
    try {
      id = window.sessionStorage.getItem(keys.session) ?? "";
      if (!id) window.sessionStorage.setItem(keys.session, (id = randomSession()));
    } catch {
      id = randomSession();
    }
    /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from browser storage */
    setSession(id);
    // "Present" from a song page adds the song to the set (once) and selects it.
    const saved = readJson<SetEntry[]>(window.localStorage, keys.set(workspace.id)) ?? [];
    const withAdded =
      addSongId && !saved.some((e) => e.songId === addSongId)
        ? [...saved, { id: crypto.randomUUID(), songId: addSongId }]
        : saved;
    setEntries(withAdded);
    if (addSongId) {
      const index = withAdded.findIndex((e) => e.songId === addSongId);
      setTimeout(() => dispatch({ type: "selectItem", item: index }), 0);
      window.history.replaceState(null, "", window.location.pathname);
    }
    setSongs(
      Object.fromEntries(
        (readJson<PresentationSong[]>(window.localStorage, keys.songs(workspace.id)) ?? []).map(
          (s) => [s.id, s],
        ),
      ),
    );
    const lines = readJson<number>(window.localStorage, keys.lines(workspace.id));
    if (lines && lines >= 1 && lines <= 8) setLinesPerSlide(lines);
    /* eslint-enable react-hooks/set-state-in-effect */
    const theme = themeSchema.safeParse(readJson(window.localStorage, keys.theme(workspace.id)));
    if (theme.success) dispatch({ type: "setTheme", theme: theme.data });
    pendingRestore.current = readJson<SavedLive>(window.sessionStorage, keys.live(id));
    setHydrated(true);
  }, [workspace.id, addSongId]);

  // Load song content (and reload when the window regains focus, e.g. after editing a song).
  const refreshSongs = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      try {
        const loaded = await loadSongsForPresentation(ids, workspace.id);
        setSongs((prev) => ({ ...prev, ...Object.fromEntries(loaded.map((s) => [s.id, s])) }));
      } catch {
        // Offline or server unreachable: keep presenting from the cached copy.
      }
    },
    [workspace.id],
  );

  const entryIds = entries.map((e) => e.songId).join(",");
  useEffect(() => {
    if (!hydrated) return;
    // Async fetch: state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshSongs(entryIds ? entryIds.split(",") : []);
    const onFocus = () => void refreshSongs(entryIds ? entryIds.split(",") : []);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [hydrated, entryIds, refreshSongs]);

  // Persist the set, appearance and song cache per workspace.
  useEffect(() => {
    if (!hydrated) return;
    writeJson(window.localStorage, keys.set(workspace.id), entries);
    writeJson(
      window.localStorage,
      keys.songs(workspace.id),
      entries.map((e) => songs[e.songId]).filter(Boolean),
    );
  }, [hydrated, entries, songs, workspace.id]);
  useEffect(() => {
    if (hydrated) writeJson(window.localStorage, keys.theme(workspace.id), state.theme);
  }, [hydrated, state.theme, workspace.id]);
  useEffect(() => {
    if (hydrated) writeJson(window.localStorage, keys.lines(workspace.id), linesPerSlide);
  }, [hydrated, linesPerSlide, workspace.id]);

  // Set entries + song content → presenter items with slides.
  const items = useMemo<PresenterItem[]>(
    () =>
      entries.map((entry) => {
        const song = songs[entry.songId];
        return {
          id: entry.id,
          songId: entry.songId,
          title: song?.title ?? "…",
          titleEn: song?.titleEn ?? null,
          lang: song?.lang ?? "am",
          slides: song
            ? buildSlides(song.sections, song.arrangement, {
                ...DEFAULT_SLIDE_SETTINGS,
                maxLinesPerSlide: linesPerSlide,
              })
            : [],
        };
      }),
    [entries, songs, linesPerSlide],
  );

  // Layout effect: the presenter state must hold the same items as the slide grid before
  // anything is painted, so a key pressed the moment slides appear is never lost.
  useLayoutEffect(() => {
    dispatch({ type: "setItems", items });
    const saved = pendingRestore.current;
    if (saved && items.length > 0 && items.every((i) => i.slides.length > 0 || songs[i.songId])) {
      pendingRestore.current = null;
      dispatch({ type: "restore", ...saved });
    }
  }, [items, songs]);

  // Remember the live position for this tab (presenter refresh recovery).
  useEffect(() => {
    if (!hydrated || !session || pendingRestore.current) return;
    const { live, selectedItem, black, clear, logo } = state;
    writeJson(window.sessionStorage, keys.live(session), {
      live,
      selectedItem,
      black,
      clear,
      logo,
    });
  }, [hydrated, session, state]);

  const displayState = useMemo(() => toDisplayState(state), [state]);
  const status = usePresentationSync(session, displayState, hydrated && Boolean(session));

  // Keyboard controls (ignored while typing in a field).
  const jumpRef = useRef(jump);
  useEffect(() => {
    jumpRef.current = jump;
  });
  useEffect(() => {
    let clearJump: ReturnType<typeof setTimeout>;
    const onKey = (event: KeyboardEvent) => {
      const command = commandForKey(event, event.target as HTMLElement | null);
      if (!command || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      clearTimeout(clearJump);
      switch (command.type) {
        case "digit":
          setJump((j) => (j + command.digit).slice(-3));
          clearJump = setTimeout(() => setJump(""), 3_000);
          return;
        case "enter": {
          const n = Number(jumpRef.current);
          if (n > 0) dispatch({ type: "jump", number: n });
          else dispatch({ type: "next" });
          setJump("");
          return;
        }
        case "escape":
          setJump("");
          if (document.fullscreenElement) void document.exitFullscreen();
          return;
        case "black":
          return dispatch({ type: "toggleBlack" });
        case "clear":
          return dispatch({ type: "toggleClear" });
        case "logo":
          return dispatch({ type: "toggleLogo" });
        default:
          setJump("");
          dispatch({ type: command.type });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(clearJump);
    };
  }, []);

  const addSong = (songId: string) => {
    setEntries((prev) => [...prev, { id: crypto.randomUUID(), songId }]);
    void refreshSongs([songId]);
  };

  const preview = previewCursor(state);
  const previewState: DisplayState = {
    ...displayState,
    slide: slideContent(state, preview),
    black: false,
    clear: false,
    logo: false,
  };
  const liveItem = state.live ? items[state.live.item] : undefined;
  const nextText = preview
    ? (items[preview.item]?.slides[preview.slide]?.lines.join(" / ") ?? "")
    : t("endOfSet");

  return (
    <>
      <div className="flex h-dvh items-center justify-center p-8 text-center xl:hidden">
        <p className="max-w-md text-text-secondary">{t("tooSmall")}</p>
      </div>
      <div
        className="hidden h-dvh grid-rows-[auto_minmax(0,1fr)_auto] xl:grid"
        data-testid="studio"
      >
        <header className="flex h-12 items-center gap-3 border-b border-border px-3">
          <Brand className="[&>span:last-child]:hidden" />
          <h1 className="text-sm font-semibold">{t("title")}</h1>
          <span className="truncate text-xs text-text-muted">{workspace.name}</span>
          <p className="ml-auto truncate text-xs text-text-muted">{t("shortcuts")}</p>
          <IconButton
            size="icon-sm"
            label={panelOpen ? t("appearance.hide") : t("appearance.show")}
            onClick={() => setPanelOpen((o) => !o)}
            aria-pressed={panelOpen}
          >
            {panelOpen ? <PanelRightCloseIcon /> : <PanelRightOpenIcon />}
          </IconButton>
        </header>

        <div
          className={cn(
            "grid min-h-0",
            panelOpen ? "grid-cols-[18rem_minmax(0,1fr)_20rem]" : "grid-cols-[18rem_minmax(0,1fr)]",
          )}
        >
          <SetPanel
            items={items}
            selectedItem={state.selectedItem}
            liveItem={state.live?.item ?? null}
            workspace={workspace}
            onSelect={(item) => dispatch({ type: "selectItem", item })}
            onAdd={addSong}
            onMove={(from, to) => setEntries((prev) => moveItem(prev, from, to))}
            onRemove={(index) => setEntries((prev) => prev.filter((_, i) => i !== index))}
          />

          <main className="flex min-h-0 flex-col">
            <div className="grid grid-cols-2 gap-3 border-b border-border p-3">
              <figure className="grid gap-1.5">
                <figcaption className="flex items-center justify-between text-xs font-semibold text-text-secondary">
                  {t("preview")}
                </figcaption>
                <div className="aspect-video overflow-hidden rounded-md border border-border">
                  <Stage state={previewState} animate={false} testIdPrefix="preview" />
                </div>
                <p className="truncate text-xs text-text-muted" data-testid="next-text">
                  <span className="font-semibold text-text-secondary">{t("nextUp")}:</span>{" "}
                  {nextText}
                </p>
              </figure>
              <figure className="grid gap-1.5">
                <figcaption className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
                  <span className="size-2 rounded-full bg-danger" aria-hidden />
                  {t("live")}
                </figcaption>
                <div className="aspect-video overflow-hidden rounded-md border-2 border-danger/70">
                  <Stage state={displayState} testIdPrefix="live" />
                </div>
                <p className="truncate text-xs text-text-muted">{liveItem?.title ?? ""}</p>
              </figure>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SlideGrid
                item={items[state.selectedItem]}
                itemIndex={state.selectedItem}
                live={state.live}
                preview={preview}
                onGoLive={(cursor) => dispatch({ type: "goLive", cursor })}
              />
            </div>
          </main>

          {panelOpen ? (
            <aside
              className="flex min-h-0 flex-col border-l border-border bg-surface-sunken"
              aria-label={t("appearance.title")}
            >
              <h2 className="px-3 pt-3 text-sm font-semibold">{t("appearance.title")}</h2>
              <AppearancePanel
                theme={state.theme}
                linesPerSlide={linesPerSlide}
                churchName={workspace.logoText}
                onTheme={(theme: Theme) => dispatch({ type: "setTheme", theme })}
                onLinesPerSlide={setLinesPerSlide}
              />
            </aside>
          ) : null}
        </div>

        <footer className="flex h-14 items-center gap-2 border-t border-border bg-surface-elevated px-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => dispatch({ type: "prev" })}
            aria-label={t("previous")}
            data-testid="prev"
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button
            size="sm"
            onClick={() => dispatch({ type: "next" })}
            aria-label={t("next")}
            data-testid="next"
          >
            <ChevronRightIcon aria-hidden />
          </Button>
          <span
            className="min-w-28 text-sm text-text-secondary tabular-nums"
            data-testid="slide-position"
          >
            {state.live && liveItem
              ? t("slideOf", { n: state.live.slide + 1, total: liveItem.slides.length })
              : "—"}
          </span>
          {jump ? (
            <span
              className="rounded-md bg-accent-soft px-2 py-1 text-sm text-accent-text"
              data-testid="jump-buffer"
            >
              {t("jumpTo", { n: jump })}
            </span>
          ) : null}
          <div className="mx-auto flex items-center gap-1.5">
            {(
              [
                ["black", state.black, "toggleBlack"],
                ["clear", state.clear, "toggleClear"],
                ["logo", state.logo, "toggleLogo"],
              ] as const
            ).map(([name, on, action]) => (
              <Button
                key={name}
                size="sm"
                variant={on ? "primary" : "outline"}
                aria-pressed={on}
                title={t(`${name}Hint`)}
                onClick={() => dispatch({ type: action })}
                data-testid={`toggle-${name}`}
                className={cn(on && name === "black" && "bg-black text-white hover:bg-black")}
              >
                {t(name)}
              </Button>
            ))}
          </div>
          {session ? <DisplayButton session={session} status={status} /> : null}
          <a
            href={`/${locale}/library`}
            className="ml-2 inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm text-text-secondary hover:bg-surface-hover hover:text-text-primary"
          >
            <LogOutIcon aria-hidden className="size-4" />
            {t("exit")}
          </a>
        </footer>
      </div>
    </>
  );
}
