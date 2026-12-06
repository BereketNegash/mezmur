"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ListOrderedIcon,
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
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { readJson, writeJson } from "@/lib/presentation/channel";
import { commandForKey } from "@/lib/presentation/keyboard";
import {
  initialPresenterState,
  presenterReducer,
  previewCursor,
  slideContent,
  themeFor,
  toDisplayState,
  type Cursor,
  type PresenterItem,
} from "@/lib/presentation/presenter";
import { themeSchema, type DisplayState, type Theme } from "@/lib/presentation/schema";
import { DEFAULT_THEME, footerMetrics } from "@/lib/presentation/themes";
import { studioThemeKey } from "@/lib/presentation/looks";
import { resolveTheme, themeForStorage } from "@/lib/presentation/resolve";
import type { StudioMedia } from "@/lib/media/queries";
import { STUDIO_SHELL } from "@/lib/offline/constants";
import { getPackage } from "@/lib/offline/store";
import { buildSlides, buildTextSlides, DEFAULT_SLIDE_SETTINGS } from "@/lib/slides/engine";
import { moveItem } from "@/lib/songs/arrangement";
import { loadSongsForPresentation, type PresentationSong } from "@/lib/studio/actions";
import { normalizeEntries, withFreshVerses, type SetEntry } from "@/lib/studio/set-entries";
import { loadVerseListsForPresentationAction } from "@/lib/verses/actions";
import { verseCapacity } from "@/lib/verses/layout";
import { versePresenterSlides } from "@/lib/verses/present";
import type { PresentationVerseList } from "@/lib/verses/schema";
import { buildVerseSlides } from "@/lib/verses/slides";
import { cn } from "@/lib/utils";

import { AppearancePanel } from "./appearance-panel";
import { DisplayButton } from "./display-button";
import { SetPanel } from "./set-panel";
import type { MediaPermissions } from "./church-media";
import { OrderDialog } from "./order-dialog";
import { SlideGrid } from "./slide-grid";
import { usePresentationSync } from "./use-presentation-sync";

interface SavedLive {
  live: Cursor | null;
  selectedItem: number;
  black: boolean;
  clear: boolean;
  logo: boolean;
}

const keys = {
  set: (org: string) => `mezmur.studio.set.${org}`,
  /** A planned service's set as last shown here (keeps studio-only additions on refresh). */
  service: (id: string) => `mezmur.studio.service.${id}`,
  theme: studioThemeKey,
  lines: (org: string) => `mezmur.studio.lines.${org}`,
  songs: (org: string) => `mezmur.studio.songs.${org}`,
  session: "mezmur.studio.session",
  live: (session: string, set: string) => `mezmur.studio.live.${session}.${set}`,
};

const randomSession = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 16);

export interface StudioServiceProp {
  id: string;
  title: string;
  updatedAt: string;
  entries: SetEntry[];
}

export function Studio({
  workspace,
  service,
  addSongId,
  addVerses = null,
  media: initialMedia,
  permissions,
  offline = null,
  guest = false,
}: {
  workspace: { id: string; name: string; logoText: string; canEdit: boolean };
  /** A planned service to present; null for the quick set. */
  service: StudioServiceProp | null;
  addSongId: string | null;
  /** "Present" from a sermon verse list: added to the quick set (once) and selected. */
  addVerses?: PresentationVerseList | null;
  /** The church's themes, uploaded backgrounds, favourites and logo. */
  media: StudioMedia;
  permissions: MediaPermissions;
  /** Presenting a downloaded service: songs come from the package, never the server. */
  offline?: { songs: PresentationSong[] } | null;
  /** No account: public songs and built-in looks only. */
  guest?: boolean;
}) {
  const t = useTranslations("studio");
  const tPlanner = useTranslations("planner");
  const tOffline = useTranslations("offline");
  const locale = useLocale();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState("");
  const [entries, setEntries] = useState<SetEntry[]>([]);
  const [songs, setSongs] = useState<Record<string, PresentationSong>>({});
  const [linesPerSlide, setLinesPerSlide] = useState(DEFAULT_SLIDE_SETTINGS.maxLinesPerSlide);
  const [panelOpen, setPanelOpen] = useState(true);
  const [jump, setJump] = useState("");
  const [media, setMediaState] = useState(initialMedia);
  const setMedia = useCallback(
    (update: (m: StudioMedia) => StudioMedia) => setMediaState(update),
    [],
  );
  const [orderOpen, setOrderOpen] = useState(false);
  const [state, dispatch] = useReducer(presenterReducer, undefined, () =>
    initialPresenterState(DEFAULT_THEME, workspace.logoText, [], initialMedia.logoUrl),
  );
  const pendingRestore = useRef<SavedLive | null>(null);
  const setKey = service ? `service.${service.id}` : `quick.${workspace.id}`;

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
    if (service) {
      // The planned service, unless this browser holds the same version with additions.
      const stored = readJson<{ updatedAt: string; entries: unknown }>(
        window.localStorage,
        keys.service(service.id),
      );
      // Verse lists as loaded just now: edited since, or deleted since (then left out).
      const lists = Object.fromEntries(
        service.entries.flatMap((e) => (e.kind === "verses" ? [[e.verseListId, e.list]] : [])),
      );
      const planned = new Set(service.entries.map((e) => e.id));
      setEntries(
        stored?.updatedAt === service.updatedAt
          ? withFreshVerses(
              normalizeEntries(stored.entries).filter(
                (e) => e.kind !== "verses" || e.extra || planned.has(e.id),
              ),
              lists,
            )
          : service.entries,
      );
    }
    // "Present" from a song page or a verse list adds it to the set (once) and selects it.
    let saved = service
      ? []
      : normalizeEntries(readJson(window.localStorage, keys.set(workspace.id)));
    if (addVerses) saved = withFreshVerses(saved, { [addVerses.id]: addVerses });
    const withAdded: SetEntry[] =
      addSongId && !saved.some((e) => e.kind === "song" && e.songId === addSongId)
        ? [...saved, { id: crypto.randomUUID(), kind: "song", songId: addSongId }]
        : addVerses && !saved.some((e) => e.kind === "verses" && e.verseListId === addVerses.id)
          ? [
              ...saved,
              {
                id: crypto.randomUUID(),
                kind: "verses",
                verseListId: addVerses.id,
                list: addVerses,
              },
            ]
          : saved;
    if (!service) setEntries(withAdded);
    if ((addSongId || addVerses) && !service) {
      const index = withAdded.findIndex((e) =>
        e.kind === "song"
          ? e.songId === addSongId
          : e.kind === "verses" && e.verseListId === addVerses?.id,
      );
      setTimeout(() => dispatch({ type: "selectItem", item: index }), 0);
      window.history.replaceState(null, "", window.location.pathname);
    }
    setSongs(
      Object.fromEntries(
        [
          ...(readJson<PresentationSong[]>(window.localStorage, keys.songs(workspace.id)) ?? []),
          ...(offline?.songs ?? []),
        ].map((s) => [s.id, s]),
      ),
    );
    // A downloaded copy of this service: present from it straight away, whatever the network.
    if (service && !offline)
      void getPackage(service.id).then((pkg) => {
        if (pkg)
          setSongs((prev) => ({
            ...Object.fromEntries(pkg.songs.map((s) => [s.id, s])),
            ...prev,
          }));
      });
    const lines = readJson<number>(window.localStorage, keys.lines(workspace.id));
    if (lines && lines >= 1 && lines <= 8) setLinesPerSlide(lines);
    /* eslint-enable react-hooks/set-state-in-effect */
    // This browser's last look for the workspace, else the church default theme.
    const theme = themeSchema.safeParse(readJson(window.localStorage, keys.theme(workspace.id)));
    const churchDefault = initialMedia.themes.find((s) => s.id === initialMedia.defaultThemeId);
    const start = theme.success ? theme.data : churchDefault?.theme;
    if (start) dispatch({ type: "setTheme", theme: resolveTheme(start, initialMedia.uploads) });
    pendingRestore.current = readJson<SavedLive>(window.sessionStorage, keys.live(id, setKey));
    setHydrated(true);
    // `service` is fixed for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.id, addSongId, addVerses?.id, setKey]);

  // Load song content (and reload when the window regains focus, e.g. after editing a song).
  const refreshSongs = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0 || offline) return;
      try {
        const loaded = await loadSongsForPresentation(ids, guest ? null : workspace.id);
        setSongs((prev) => ({ ...prev, ...Object.fromEntries(loaded.map((s) => [s.id, s])) }));
      } catch {
        // Offline or server unreachable: keep presenting from the cached copy.
      }
    },
    [workspace.id, offline, guest],
  );

  const entryIds = entries.flatMap((e) => (e.kind === "song" ? [e.songId] : [])).join(",");
  useEffect(() => {
    if (!hydrated) return;
    // Async fetch: state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshSongs(entryIds ? entryIds.split(",") : []);
    const onFocus = () => void refreshSongs(entryIds ? entryIds.split(",") : []);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [hydrated, entryIds, refreshSongs]);

  // The latest saved verses of the set's verse lists (e.g. after a verse was corrected in
  // another tab). A list that can't be loaded keeps the copy the set already has.
  const verseListIds = entries
    .flatMap((e) => (e.kind === "verses" ? [e.verseListId] : []))
    .join(",");
  useEffect(() => {
    if (!hydrated || !verseListIds || offline || guest) return;
    const refresh = async () => {
      try {
        const lists = await loadVerseListsForPresentationAction(verseListIds.split(","));
        setEntries((prev) => withFreshVerses(prev, lists));
      } catch {
        // Offline or server unreachable: keep presenting from the copy in the set.
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [hydrated, verseListIds, offline, guest]);

  // Persist the set, appearance and song cache per workspace.
  useEffect(() => {
    if (!hydrated) return;
    if (service)
      writeJson(window.localStorage, keys.service(service.id), {
        updatedAt: service.updatedAt,
        entries,
      });
    else writeJson(window.localStorage, keys.set(workspace.id), entries);
    writeJson(
      window.localStorage,
      keys.songs(workspace.id),
      entries.flatMap((e) => (e.kind === "song" && songs[e.songId] ? [songs[e.songId]] : [])),
    );
  }, [hydrated, entries, songs, workspace.id, service]);
  useEffect(() => {
    if (hydrated)
      writeJson(window.localStorage, keys.theme(workspace.id), themeForStorage(state.theme));
  }, [hydrated, state.theme, workspace.id]);
  useEffect(() => {
    if (hydrated) writeJson(window.localStorage, keys.lines(workspace.id), linesPerSlide);
  }, [hydrated, linesPerSlide, workspace.id]);

  // Set entries + song content → presenter items with slides.
  // A theme chosen in the planner, fitted to this projector's screen shape and margins.
  const { aspect, safeArea } = state.theme;
  const themeOverride = useCallback(
    (themeId: string | null | undefined) => {
      const saved = themeId ? media.themes.find((s) => s.id === themeId) : undefined;
      return saved ? { ...resolveTheme(saved.theme, media.uploads), aspect, safeArea } : null;
    },
    [media.themes, media.uploads, aspect, safeArea],
  );

  // Verse slides hold as many verses as fit the item's screen (shape, margins, footer).
  const footerFor = useCallback(
    (theme: Theme) =>
      theme.footer.enabled && workspace.logoText ? footerMetrics(theme).reserve : 0,
    [workspace.logoText],
  );
  const studioFooter = footerFor(state.theme);

  const items = useMemo<PresenterItem[]>(() => {
    const settings = { ...DEFAULT_SLIDE_SETTINGS, maxLinesPerSlide: linesPerSlide };
    return entries.map((entry): PresenterItem => {
      if (entry.kind === "verses") {
        const override = themeOverride(entry.themeId);
        const capacity = verseCapacity(aspect, {
          safeArea,
          footerReserve: override ? footerFor(override) : studioFooter,
        });
        return {
          id: entry.id,
          songId: "",
          kind: "verses",
          verseListId: entry.verseListId,
          title: entry.list.title || tPlanner("kinds.verses"),
          titleEn: null,
          secondary: null,
          lang: /\p{Script=Ethiopic}/u.test(entry.list.title) ? "am" : "en",
          extra: entry.extra,
          themeOverride: override,
          slides: versePresenterSlides(
            buildVerseSlides(entry.list.items, {
              mode: entry.list.slideMode,
              versesPerSlide: entry.list.versesPerSlide,
              capacity,
            }),
          ),
        };
      }
      if (entry.kind !== "song") {
        // Custom slides and announcements show their text (or the title when there is none);
        // scripture shows the reference under the text.
        const text = entry.kind === "blank" ? "" : entry.text.trim() ? entry.text : entry.title;
        return {
          id: entry.id,
          songId: "",
          kind: entry.kind,
          title: entry.title || entry.reference || tPlanner(`kinds.${entry.kind}`),
          titleEn: null,
          secondary: entry.kind === "scripture" ? entry.reference || null : null,
          lang: "am",
          extra: entry.extra,
          themeOverride: themeOverride(entry.themeId),
          slides: buildTextSlides(entry.id, text, settings),
        };
      }
      const song = songs[entry.songId];
      const sections = entry.sectionId
        ? (song?.sections.filter((s) => s.id === entry.sectionId) ?? [])
        : (song?.sections ?? []);
      const order = entry.sectionId
        ? [entry.sectionId]
        : entry.sequence?.length
          ? entry.sequence
          : (song?.arrangement ?? []);
      return {
        id: entry.id,
        songId: entry.songId,
        kind: "song",
        title: song?.title ?? "…",
        titleEn: song?.titleEn ?? null,
        lang: song?.lang ?? "am",
        extra: entry.extra,
        themeOverride: themeOverride(entry.themeId),
        slides: song ? buildSlides(sections, order, settings) : [],
      };
    });
  }, [
    entries,
    songs,
    linesPerSlide,
    tPlanner,
    themeOverride,
    aspect,
    safeArea,
    footerFor,
    studioFooter,
  ]);

  // Layout effect: the presenter state must hold the same items as the slide grid before
  // anything is painted, so a key pressed the moment slides appear is never lost.
  useLayoutEffect(() => {
    dispatch({ type: "setItems", items });
    const saved = pendingRestore.current;
    if (
      saved &&
      items.length > 0 &&
      items.every((i) => i.kind !== "song" || i.slides.length > 0 || songs[i.songId])
    ) {
      pendingRestore.current = null;
      dispatch({ type: "restore", ...saved });
    }
  }, [items, songs]);

  // Remember the live position for this tab (presenter refresh recovery).
  useEffect(() => {
    if (!hydrated || !session || pendingRestore.current) return;
    const { live, selectedItem, black, clear, logo } = state;
    writeJson(window.sessionStorage, keys.live(session, setKey), {
      live,
      selectedItem,
      black,
      clear,
      logo,
    });
  }, [hydrated, session, state, setKey]);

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
    // In a planned service, additions are for this presentation only (marked "Added in studio").
    setEntries((prev) => [
      ...prev,
      { id: crypto.randomUUID(), kind: "song", songId, extra: service ? true : undefined },
    ]);
    void refreshSongs([songId]);
  };

  const preview = previewCursor(state);
  const previewState: DisplayState = {
    ...displayState,
    theme: themeFor(state, preview),
    slide: slideContent(state, preview),
    black: false,
    clear: false,
    logo: false,
  };
  const liveItem = state.live ? items[state.live.item] : undefined;
  const selectedEntry = entries[state.selectedItem];
  const selectedSong = selectedEntry?.kind === "song" ? songs[selectedEntry.songId] : undefined;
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
          {service ? (
            <>
              <span className="truncate text-sm font-medium" data-testid="studio-service-title">
                {service.title}
              </span>
              {offline ? (
                <Badge variant="warning" data-testid="studio-offline">
                  {tOffline("offlineBadge")}
                </Badge>
              ) : (
                <a
                  href={`/${locale}/services/${service.id}`}
                  className="shrink-0 text-xs text-accent-text underline-offset-2 hover:underline"
                >
                  {t("editService")}
                </a>
              )}
            </>
          ) : null}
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
            offline={Boolean(offline)}
            guest={guest}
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
              {selectedEntry?.kind === "song" &&
              !selectedEntry.sectionId &&
              !selectedEntry.sequence?.length &&
              selectedSong?.sections.length &&
              permissions.canPresent ? (
                <div className="flex items-center justify-end gap-2 px-3 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setOrderOpen(true)}
                    data-testid="edit-order"
                  >
                    <ListOrderedIcon aria-hidden />
                    {t("order.edit")}
                  </Button>
                </div>
              ) : null}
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
                organizationId={workspace.id}
                media={media}
                setMedia={setMedia}
                permissions={permissions}
                churchMedia={!guest}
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
          {session ? (
            <DisplayButton session={session} status={status} offline={Boolean(offline)} />
          ) : null}
          <a
            href={
              offline
                ? STUDIO_SHELL
                : service
                  ? `/${locale}/services/${service.id}`
                  : `/${locale}/library`
            }
            className="ml-2 inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm text-text-secondary hover:bg-surface-hover hover:text-text-primary"
          >
            <LogOutIcon aria-hidden className="size-4" />
            {t("exit")}
          </a>
        </footer>
      </div>
      {selectedSong ? (
        <OrderDialog
          open={orderOpen}
          onOpenChange={setOrderOpen}
          song={selectedSong}
          organizationId={workspace.id}
          onSaved={() => void refreshSongs([selectedSong.id])}
        />
      ) : null}
    </>
  );
}
