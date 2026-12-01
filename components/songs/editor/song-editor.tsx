"use client";

import {
  AlertTriangleIcon,
  CheckIcon,
  CloudOffIcon,
  LoaderIcon,
  PencilLineIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, EmptyState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { Link, useRouter } from "@/i18n/navigation";
import { cleanSequence } from "@/lib/songs/arrangement";
import {
  createAlbumAction,
  createArtistAction,
  createCategoryAction,
  deleteSongAction,
  findSimilarSongsAction,
  saveSongAction,
  type SaveSongResult,
  type SimilarSong,
} from "@/lib/songs/actions";
import { isPlainOrder, type PasteImportResult } from "@/lib/songs/paste-import";
import {
  RIGHTS_STATUSES,
  SONG_LANGUAGES,
  type RightsStatus,
  type SongLanguage,
} from "@/lib/validation/song";
import { cn } from "@/lib/utils";

import { ArrangementEditor } from "./arrangement-editor";
import { PasteImportDialog } from "./paste-import-dialog";
import { SectionsEditor, type EditorSection } from "./sections-editor";
import { useAutosave, type SaveStatus } from "./use-autosave";

export interface EditorSong {
  id: string;
  organizationId: string;
  titleAm: string;
  titleEn: string;
  transliteration: string;
  language: SongLanguage;
  key: string;
  tempo: number | null;
  categoryId: string | null;
  albumId: string | null;
  artistIds: string[];
  rightsStatus: RightsStatus;
  copyrightOwner: string;
  licenseReference: string;
  sourceNote: string;
  sections: EditorSection[];
  arrangement: string[];
}

const STATUS_ICON: Record<SaveStatus, typeof CheckIcon> = {
  saved: CheckIcon,
  saving: LoaderIcon,
  unsaved: PencilLineIcon,
  offline: CloudOffIcon,
  error: AlertTriangleIcon,
  needsTitle: PencilLineIcon,
  notAllowed: AlertTriangleIcon,
};

function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const t = useTranslations("editor");
  const Icon = STATUS_ICON[status];
  const bad = status === "error" || status === "notAllowed" || status === "offline";
  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="save-status"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 text-sm",
        bad ? "text-warning" : "text-text-muted",
        status === "saved" && "text-success",
      )}
    >
      <Icon aria-hidden className={cn("size-4", status === "saving" && "animate-spin")} />
      {t(`status.${status}`)}
      {status === "error" ? (
        <Button variant="link" size="sm" className="h-auto" onClick={onRetry}>
          <RotateCwIcon aria-hidden />
          {t("retry")}
        </Button>
      ) : null}
    </span>
  );
}

export function SongEditor({
  initial,
  isNew,
  workspaceName,
  catalog,
}: {
  initial: EditorSong;
  isNew: boolean;
  workspaceName: string;
  catalog: { categories: ComboboxOption[]; artists: ComboboxOption[]; albums: ComboboxOption[] };
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [song, setSong] = useState<EditorSong>(initial);
  const [saved, setSaved] = useState(!isNew);
  const [options, setOptions] = useState(catalog);
  const [similar, setSimilar] = useState<SimilarSong[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [leaving, startLeave] = useTransition();

  const update = (patch: Partial<EditorSong>) => setSong((s) => ({ ...s, ...patch }));

  const save = useCallback(
    (value: EditorSong): Promise<SaveSongResult> => saveSongAction(value),
    [],
  );
  const onSaved = useCallback(
    (result: Extract<SaveSongResult, { ok: true }>) => {
      if (!saved) {
        setSaved(true);
        // Keep the URL stable for refreshes without remounting the editor.
        window.history.replaceState(null, "", `/${locale}/songs/${result.id}/edit`);
      }
    },
    [locale, saved],
  );
  const canSave = song.titleAm.trim().length > 0;
  const { status, dirty, flush } = useAutosave({
    value: song,
    save,
    canSave,
    initiallySaved: !isNew,
    onSaved,
  });

  // Duplicate warning (Spec §9.1): same normalized title or first line in this workspace.
  const firstLine =
    song.sections[0]?.lyrics.split("\n").find((l) => l.trim() && l.trim() !== "---") ?? "";
  useEffect(() => {
    if (song.titleAm.trim().length < 2 && firstLine.trim().length < 4) return;
    const timer = setTimeout(async () => {
      setSimilar(
        await findSimilarSongsAction(song.organizationId, song.titleAm, firstLine, song.id),
      );
    }, 700);
    return () => clearTimeout(timer);
  }, [song.titleAm, firstLine, song.organizationId, song.id]);

  const setSections = (sections: EditorSection[]) =>
    setSong((s) => ({ ...s, sections, arrangement: cleanSequence(s.arrangement, sections) }));

  const importLyrics = (result: PasteImportResult) => {
    const sections = result.sections.map((s) => ({ ...s, id: crypto.randomUUID() }));
    const arrangement = isPlainOrder(result) ? [] : result.order.map((i) => sections[i]!.id);
    setSong((s) => ({ ...s, sections, arrangement }));
  };

  const done = () =>
    startLeave(async () => {
      if (!canSave && !saved) {
        router.push("/library");
        return;
      }
      if (dirty && !(await flush())) return;
      router.push(`/songs/${song.id}`);
    });

  const remove = () =>
    startDelete(async () => {
      const result = await deleteSongAction(song.id);
      if (!result.ok) {
        toast.error(t("common.errors.generic"));
        return;
      }
      toast.success(t("editor.deleted"));
      router.push("/library");
    });

  const createOption = (kind: "artists" | "albums" | "categories") => async (text: string) => {
    const create = {
      artists: createArtistAction,
      albums: createAlbumAction,
      categories: createCategoryAction,
    }[kind];
    const option = await create(song.organizationId, text);
    if (!option) {
      toast.error(t("common.errors.generic"));
      return null;
    }
    setOptions((o) => ({ ...o, [kind]: [...o[kind], option] }));
    return option;
  };

  const comboLabels = { search: t("editor.search"), empty: t("editor.noMatches") };
  const titleError =
    !canSave && (song.sections.length > 0 || song.titleEn)
      ? t("editor.validation.titleRequired")
      : undefined;

  return (
    <div className="grid gap-5 pb-16">
      <div className="sticky top-14 z-(--z-sticky) -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="grid min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold sm:text-2xl">
            {isNew && !saved ? t("editor.newTitle") : t("editor.editTitle")}
          </h1>
          <span className="truncate text-xs text-text-muted">
            {t("editor.savingTo", { workspace: workspaceName })}
          </span>
        </div>
        <SaveIndicator status={status} onRetry={() => void flush()} />
        <Button onClick={done} loading={leaving} data-testid="editor-done">
          {t("editor.done")}
        </Button>
      </div>

      {status === "notAllowed" ? <Alert>{t("editor.status.notAllowed")}</Alert> : null}

      {similar.length > 0 ? (
        <Alert variant="info" data-testid="duplicate-warning">
          <p className="font-medium">{t("editor.duplicateWarning")}</p>
          <ul className="mt-1 list-disc pl-5">
            {similar.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/songs/${s.id}`}
                  className="underline underline-offset-4"
                  target="_blank"
                >
                  {s.titleAm}
                </Link>
                {s.firstLine ? <span className="text-text-muted"> — {s.firstLine}</span> : null}
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("editor.details")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="titleAm"
            label={t("editor.titleAm")}
            error={titleError}
            className="sm:col-span-2"
          >
            {(aria) => (
              <Input
                {...aria}
                lang="am"
                value={song.titleAm}
                onChange={(e) => update({ titleAm: e.target.value })}
                maxLength={200}
                className="text-base"
                autoFocus={isNew}
              />
            )}
          </FormField>
          <FormField id="titleEn" label={t("editor.titleEn")}>
            {(aria) => (
              <Input
                {...aria}
                lang="en"
                value={song.titleEn}
                onChange={(e) => update({ titleEn: e.target.value })}
                maxLength={200}
              />
            )}
          </FormField>
          <FormField
            id="transliteration"
            label={t("editor.transliteration")}
            hint={t("editor.transliterationHint")}
          >
            {(aria) => (
              <Input
                {...aria}
                lang="en"
                value={song.transliteration}
                onChange={(e) => update({ transliteration: e.target.value })}
                maxLength={200}
              />
            )}
          </FormField>
          <FormField id="artists" label={t("editor.artists")} className="sm:col-span-2">
            {(aria) => (
              <Combobox
                {...aria}
                multiple
                options={options.artists}
                value={song.artistIds}
                onChange={(artistIds) => update({ artistIds })}
                onCreate={createOption("artists")}
                labels={{
                  ...comboLabels,
                  placeholder: t("editor.artistsPlaceholder"),
                  create: (name) => t("editor.createArtist", { name }),
                  remove: (name) => t("editor.remove", { name }),
                }}
              />
            )}
          </FormField>
          <FormField id="category" label={t("editor.category")}>
            {(aria) => (
              <Combobox
                {...aria}
                options={options.categories}
                value={song.categoryId}
                onChange={(categoryId) => update({ categoryId })}
                onCreate={createOption("categories")}
                allowClear={t("editor.categoryNone")}
                labels={{
                  ...comboLabels,
                  placeholder: t("editor.categoryNone"),
                  create: (name) => t("editor.createCategory", { name }),
                }}
              />
            )}
          </FormField>
          <FormField id="album" label={t("editor.album")}>
            {(aria) => (
              <Combobox
                {...aria}
                options={options.albums}
                value={song.albumId}
                onChange={(albumId) => update({ albumId })}
                onCreate={createOption("albums")}
                allowClear={t("editor.albumNone")}
                labels={{
                  ...comboLabels,
                  placeholder: t("editor.albumNone"),
                  create: (name) => t("editor.createAlbum", { name }),
                }}
              />
            )}
          </FormField>
          <div className="grid grid-cols-3 gap-3 sm:col-span-2">
            <FormField id="language" label={t("editor.language")}>
              {(aria) => (
                <Select
                  value={song.language}
                  onValueChange={(language) => update({ language: language as SongLanguage })}
                >
                  <SelectTrigger {...aria}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SONG_LANGUAGES.map((l) => (
                      <SelectItem key={l} value={l}>
                        {t(`songLanguages.${l}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField id="key" label={t("editor.key")}>
              {(aria) => (
                <Input
                  {...aria}
                  value={song.key}
                  onChange={(e) => update({ key: e.target.value })}
                  maxLength={12}
                  placeholder={t("editor.keyPlaceholder")}
                />
              )}
            </FormField>
            <FormField id="tempo" label={t("editor.tempo")}>
              {(aria) => (
                <Input
                  {...aria}
                  type="number"
                  inputMode="numeric"
                  min={20}
                  max={300}
                  value={song.tempo ?? ""}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    update({ tempo: Number.isFinite(n) ? Math.min(300, Math.max(20, n)) : null });
                  }}
                />
              )}
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>{t("editor.lyrics")}</CardTitle>
          {song.sections.length > 0 ? (
            <PasteImportDialog onImport={importLyrics} hasSections />
          ) : null}
        </CardHeader>
        <CardContent>
          {song.sections.length === 0 ? (
            <EmptyState
              title={t("editor.emptyLyricsTitle")}
              description={t("editor.emptyLyricsBody")}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <PasteImportDialog
                    onImport={importLyrics}
                    hasSections={false}
                    triggerVariant="primary"
                  />
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setSections([
                        {
                          id: crypto.randomUUID(),
                          type: "verse",
                          label: null,
                          number: 1,
                          lyrics: "",
                        },
                      ])
                    }
                  >
                    {t("editor.addSection")}
                  </Button>
                </div>
              }
            />
          ) : (
            <SectionsEditor sections={song.sections} onChange={setSections} />
          )}
        </CardContent>
      </Card>

      {song.sections.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("editor.order")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ArrangementEditor
              sections={song.sections}
              sequence={song.arrangement}
              onChange={(arrangement) => update({ arrangement })}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("editor.rights")}</CardTitle>
          <CardDescription>{t("editor.rightsDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="rightsStatus" label={t("editor.rightsStatus")} className="sm:col-span-2">
            {(aria) => (
              <Select
                value={song.rightsStatus}
                onValueChange={(rightsStatus) =>
                  update({ rightsStatus: rightsStatus as RightsStatus })
                }
              >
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
          <FormField id="copyrightOwner" label={t("editor.copyrightOwner")}>
            {(aria) => (
              <Input
                {...aria}
                value={song.copyrightOwner}
                onChange={(e) => update({ copyrightOwner: e.target.value })}
                maxLength={200}
              />
            )}
          </FormField>
          <FormField id="licenseReference" label={t("editor.licenseReference")}>
            {(aria) => (
              <Input
                {...aria}
                value={song.licenseReference}
                onChange={(e) => update({ licenseReference: e.target.value })}
                maxLength={500}
              />
            )}
          </FormField>
          <FormField id="sourceNote" label={t("editor.sourceNote")} className="sm:col-span-2">
            {(aria) => (
              <Textarea
                {...aria}
                value={song.sourceNote}
                onChange={(e) => update({ sourceNote: e.target.value })}
                maxLength={1000}
                rows={2}
              />
            )}
          </FormField>
        </CardContent>
      </Card>

      {saved ? (
        <div className="flex justify-end">
          <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
            <Trash2Icon aria-hidden />
            {t("editor.deleteSong")}
          </Button>
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={t("editor.deleteConfirmTitle")}
            description={t("editor.deleteConfirmBody")}
            confirmLabel={t("editor.deleteSong")}
            cancelLabel={t("common.cancel")}
            onConfirm={remove}
            pending={deleting}
            destructive
          />
        </div>
      ) : null}
    </div>
  );
}
