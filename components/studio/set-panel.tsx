"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookOpenTextIcon,
  ExternalLinkIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { useSectionName } from "@/components/songs/section-name";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import type { PresenterItem } from "@/lib/presentation/presenter";
import { saveSongAction } from "@/lib/songs/actions";
import { isPlainOrder, parsePastedLyrics } from "@/lib/songs/paste-import";
import { studioSearchAction, type StudioSearchResult } from "@/lib/studio/actions";
import { RIGHTS_STATUSES, type RightsStatus } from "@/lib/validation/song";
import { cn } from "@/lib/utils";

export function SetPanel({
  items,
  selectedItem,
  liveItem,
  workspace,
  onSelect,
  onAdd,
  onMove,
  onRemove,
  offline = false,
  guest = false,
}: {
  items: PresenterItem[];
  selectedItem: number;
  liveItem: number | null;
  workspace: { id: string; name: string; canEdit: boolean };
  onSelect: (index: number) => void;
  onAdd: (songId: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  /** Presenting a downloaded service without the internet. */
  offline?: boolean;
  /** No account: search the public library; adding songs needs registering. */
  guest?: boolean;
}) {
  const t = useTranslations("studio");
  const tOffline = useTranslations("offline");
  const tGuest = useTranslations("guest");
  const locale = useLocale();

  return (
    <aside
      className="flex min-h-0 flex-col border-r border-border bg-surface-sunken"
      aria-label={t("set")}
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <h2 className="text-sm font-semibold">{t("set")}</h2>
        {workspace.canEdit ? <QuickAddDialog workspace={workspace} onAdded={onAdd} /> : null}
        {guest ? (
          <a
            href={`/${locale}/register`}
            className="text-xs font-medium text-accent-text underline-offset-2 hover:underline"
            data-testid="guest-add-own"
          >
            {tGuest("addOwn")}
          </a>
        ) : null}
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto px-2" data-testid="set-list">
        {items.length === 0 ? (
          <li className="px-2 py-6 text-center text-sm text-text-muted">{t("setEmpty")}</li>
        ) : null}
        {items.map((item, index) => (
          <li
            key={item.id}
            className={cn(
              "group mb-1 flex items-center gap-1 rounded-md border border-transparent",
              index === selectedItem && "border-border bg-surface-elevated",
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(index)}
              aria-current={index === selectedItem ? "true" : undefined}
              className="flex min-w-0 flex-1 flex-col items-start px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
              data-testid="set-item"
            >
              <span className="flex w-full items-center gap-2">
                {liveItem === index ? (
                  <span className="size-2 shrink-0 rounded-full bg-danger" aria-hidden />
                ) : null}
                {item.kind === "verses" ? (
                  <BookOpenTextIcon
                    aria-hidden
                    className="size-3.5 shrink-0 text-accent-text"
                    data-testid="set-item-verses"
                  />
                ) : null}
                <span lang={item.lang} className="truncate text-sm font-medium">
                  {item.title}
                </span>
                {item.extra ? (
                  <Badge className="shrink-0 px-1 py-0 text-[10px]">{t("extra")}</Badge>
                ) : null}
              </span>
              <span className="text-xs text-text-muted">
                {t("slideCount", { count: item.slides.length })}
              </span>
            </button>
            <div className="flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
              <IconButton
                size="icon-sm"
                label={t("moveUp", { title: item.title })}
                disabled={index === 0}
                onClick={() => onMove(index, index - 1)}
              >
                <ArrowUpIcon />
              </IconButton>
              <IconButton
                size="icon-sm"
                label={t("moveDown", { title: item.title })}
                disabled={index === items.length - 1}
                onClick={() => onMove(index, index + 1)}
              >
                <ArrowDownIcon />
              </IconButton>
              {item.songId && !offline ? (
                <a
                  href={`/${locale}/songs/${item.songId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("editSong", { title: item.title })}
                  title={t("editSong", { title: item.title })}
                  className="flex size-8 items-center justify-center rounded-md text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                >
                  <ExternalLinkIcon className="size-4" />
                </a>
              ) : null}
              {item.verseListId && !offline ? (
                <a
                  href={`/${locale}/verses/${item.verseListId}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("editVerses", { title: item.title })}
                  title={t("editVerses", { title: item.title })}
                  className="flex size-8 items-center justify-center rounded-md text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                  data-testid="set-item-edit-verses"
                >
                  <ExternalLinkIcon className="size-4" />
                </a>
              ) : null}
              <IconButton
                size="icon-sm"
                label={t("remove", { title: item.title })}
                onClick={() => onRemove(index)}
              >
                <XIcon />
              </IconButton>
            </div>
          </li>
        ))}
      </ol>
      {offline ? (
        <p
          className="border-t border-border p-3 text-xs text-text-muted"
          data-testid="search-offline"
        >
          {tOffline("searchOffline")}
        </p>
      ) : (
        <SongSearch workspaceId={guest ? null : workspace.id} onAdd={onAdd} />
      )}
    </aside>
  );
}

function SongSearch({
  workspaceId,
  onAdd,
}: {
  workspaceId: string | null;
  onAdd: (songId: string) => void;
}) {
  const t = useTranslations("studio");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StudioSearchResult[]>([]);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      startTransition(async () => setResults(await studioSearchAction(query.trim(), workspaceId)));
    }, 250);
    return () => clearTimeout(timer.current);
  }, [query, workspaceId]);

  return (
    <div className="flex max-h-[45%] min-h-40 flex-col border-t border-border">
      <div className="relative p-2">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-text-muted"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          className="h-9 pl-8"
          data-testid="studio-search"
        />
      </div>
      <ul
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
        aria-busy={pending || undefined}
        data-testid="studio-results"
      >
        {!pending && results.length === 0 ? (
          <li className="px-2 py-3 text-center text-xs text-text-muted">{t("noResults")}</li>
        ) : null}
        {results.map((r) => (
          <li
            key={`${r.isPublic}-${r.id}`}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-hover"
          >
            <div className="grid min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm">{r.title}</span>
                {r.isPublic ? <Badge className="px-1 py-0 text-[10px]">{t("public")}</Badge> : null}
              </span>
              {r.line ? <span className="truncate text-xs text-text-muted">{r.line}</span> : null}
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2"
              onClick={() => onAdd(r.id)}
              aria-label={t("addTo", { title: r.title })}
            >
              <PlusIcon aria-hidden />
              {t("add")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Paste a new song's lyrics right in the studio; it's saved and added to the set. */
function QuickAddDialog({
  workspace,
  onAdded,
}: {
  workspace: { id: string; name: string };
  onAdded: (songId: string) => void;
}) {
  const t = useTranslations();
  const sectionName = useSectionName();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [rights, setRights] = useState<RightsStatus>("church_use_only");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const parsed = useMemo(() => parsePastedLyrics(lyrics), [lyrics]);

  const reset = () => {
    setTitle("");
    setLyrics("");
    setError(null);
  };

  const save = () => {
    if (!title.trim()) return setError(t("studio.titleRequired"));
    if (parsed.sections.length === 0) return setError(t("studio.lyricsRequired"));
    startTransition(async () => {
      const sections = parsed.sections.map((s) => ({ ...s, id: crypto.randomUUID() }));
      const result = await saveSongAction({
        id: crypto.randomUUID(),
        organizationId: workspace.id,
        titleAm: title,
        rightsStatus: rights,
        sections,
        arrangement: isPlainOrder(parsed) ? [] : parsed.order.map((i) => sections[i]!.id),
      });
      if (!result.ok) {
        setError(
          result.error === "notAllowed"
            ? t("editor.status.notAllowed")
            : t("common.errors.generic"),
        );
        return;
      }
      onAdded(result.id);
      toast.success(t("studio.quickAdded", { title: title.trim() }));
      setOpen(false);
      reset();
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary" className="h-8" data-testid="studio-new-song">
          <PlusIcon aria-hidden />
          {t("studio.newSong")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl" closeLabel={t("common.close")}>
        <DialogHeader>
          <DialogTitle>{t("studio.quickAddTitle")}</DialogTitle>
          <DialogDescription>
            {t("studio.quickAddDescription", { workspace: workspace.name })}
          </DialogDescription>
        </DialogHeader>
        {error ? <Alert>{error}</Alert> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-3">
            <FormField id="quick-title" label={t("studio.titleLabel")}>
              {(aria) => (
                <Input
                  {...aria}
                  lang="am"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  data-testid="quick-title"
                />
              )}
            </FormField>
            <FormField
              id="quick-lyrics"
              label={t("editor.lyrics")}
              hint={t("editor.pasteDescription")}
            >
              {(aria) => (
                <Textarea
                  {...aria}
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                  placeholder={t("editor.pastePlaceholder")}
                  className="min-h-56 text-base leading-relaxed"
                  data-testid="quick-lyrics"
                />
              )}
            </FormField>
            <FormField id="quick-rights" label={t("editor.rightsStatus")}>
              {(aria) => (
                <Select value={rights} onValueChange={(v) => setRights(v as RightsStatus)}>
                  <SelectTrigger {...aria}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RIGHTS_STATUSES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`rightsStatuses.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          </div>
          <div className="grid content-start gap-2" aria-live="polite">
            <h3 className="text-sm font-medium text-text-secondary">{t("editor.pastePreview")}</h3>
            {parsed.sections.length === 0 ? (
              <p className="text-sm text-text-muted">{t("editor.pasteNothing")}</p>
            ) : (
              <ol className="grid max-h-96 gap-2 overflow-y-auto pr-1">
                {parsed.sections.map((section, i) => (
                  <li key={i} className="rounded-md border border-border bg-surface-sunken p-2.5">
                    <Badge variant="accent" className="mb-1">
                      {sectionName(section)}
                    </Badge>
                    <p className="line-clamp-3 text-sm whitespace-pre-line text-text-secondary">
                      {section.lyrics}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={save} loading={pending} data-testid="quick-save">
            {t("studio.saveAndAdd")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
