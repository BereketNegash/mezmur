"use client";

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FileTextIcon,
  PresentationIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";

import { useSectionName } from "@/components/songs/section-name";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants, IconButton } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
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
import { Link } from "@/i18n/navigation";
import { findExistingSongsAction, importSongsAction } from "@/lib/import/actions";
import { blocking, toCandidates, toSongInput, type ImportCandidate } from "@/lib/import/candidates";
import {
  extractFile,
  textBlocks,
  type ExtractError,
  type ImportSource,
} from "@/lib/import/extract";
import { chooseMode, SPLIT_MODES, splitSource, type SplitMode } from "@/lib/import/split";
import { createAlbumAction, createArtistAction } from "@/lib/songs/actions";
import { sectionShortCode } from "@/lib/songs/sections";
import { cn } from "@/lib/utils";
import { RIGHTS_STATUSES, type RightsStatus } from "@/lib/validation/song";

interface FileEntry {
  id: string;
  name: string;
  size: number;
  source?: ImportSource;
  error?: ExtractError;
}

type Candidate = ImportCandidate & { sourceId: string };

const BATCH = 25;
const ACCEPT =
  ".docx,.pptx,.txt,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation";

export function SongImporter({
  workspace,
  catalog,
}: {
  workspace: { id: string; name: string };
  catalog: { artists: ComboboxOption[]; albums: ComboboxOption[] };
}) {
  const t = useTranslations();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [pasted, setPasted] = useState("");
  const deferredPaste = useDeferredValue(pasted);
  const [mode, setMode] = useState<SplitMode>("auto");
  const [options, setOptions] = useState(catalog);
  const [artistIds, setArtistIds] = useState<string[]>([]);
  const [albumId, setAlbumId] = useState<string | null>(null);
  const [rights, setRights] = useState<RightsStatus>("unknown");
  const [edits, setEdits] = useState<Record<string, { title?: string; include?: boolean }>>({});
  /** Duplicate check results by candidate key (null = checked, nothing similar). */
  const [existing, setExisting] = useState<Record<string, { id: string; title: string } | null>>(
    {},
  );
  const [phase, setPhase] = useState<"edit" | "importing" | "done">("edit");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [outcome, setOutcome] = useState<{ imported: number; failed: string[] }>({
    imported: 0,
    failed: [],
  });
  const [dragging, setDragging] = useState(false);

  // Read files on this computer.
  const addFiles = useCallback(async (list: FileList | File[]) => {
    const entries: FileEntry[] = [];
    for (const file of Array.from(list)) {
      const id = `${file.name}:${file.size}:${file.lastModified}`;
      const result = extractFile(file.name, new Uint8Array(await file.arrayBuffer()));
      entries.push(
        result.ok
          ? { id, name: file.name, size: file.size, source: result.source }
          : { id, name: file.name, size: file.size, error: result.error },
      );
    }
    setFiles((prev) => [...prev, ...entries.filter((e) => !prev.some((p) => p.id === e.id))]);
  }, []);

  // Sources → songs. Keys are per source so edits survive adding another file.
  const candidates = useMemo<Candidate[]>(() => {
    const sources: { id: string; source: ImportSource }[] = files.flatMap((f) =>
      f.source && !f.source.legacyFont ? [{ id: f.id, source: f.source }] : [],
    );
    if (deferredPaste.trim())
      sources.push({
        id: "paste",
        source: {
          name: t("import.pasted"),
          kind: "paste",
          blocks: textBlocks(deferredPaste),
          legacyFont: false,
        },
      });
    const owners: string[] = [];
    const raw = sources.flatMap(({ id, source }) => {
      const songs = splitSource(source, mode);
      owners.push(...songs.map(() => id));
      return songs;
    });
    const counters = new Map<string, number>();
    return toCandidates(raw).map((c, i) => {
      const sourceId = owners[i]!;
      const n = counters.get(sourceId) ?? 0;
      counters.set(sourceId, n + 1);
      return { ...c, key: `${mode}|${sourceId}|${n}`, sourceId };
    });
  }, [files, deferredPaste, mode, t]);

  // Look for songs that are already in the workspace.
  useEffect(() => {
    const pending = candidates.filter((c) => !(c.key in existing) && c.title);
    if (!pending.length) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const found: Record<string, { id: string; title: string }> = {};
      for (let i = 0; i < pending.length && alive; i += 100) {
        Object.assign(
          found,
          await findExistingSongsAction(
            workspace.id,
            pending
              .slice(i, i + 100)
              .map((c) => ({ key: c.key, title: c.title, firstLine: c.firstLine })),
          ),
        );
      }
      if (!alive) return;
      // Remember the misses too, so they aren't checked again.
      setExisting((prev) => ({
        ...prev,
        ...Object.fromEntries(pending.map((c) => [c.key, found[c.key] ?? null])),
      }));
    }, 500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [candidates, existing, workspace.id]);

  const titleOf = (c: Candidate) => edits[c.key]?.title ?? c.title;
  const blocked = (c: Candidate) => blocking({ issues: c.issues, title: titleOf(c) });
  const included = (c: Candidate) =>
    !blocked(c) && (edits[c.key]?.include ?? (!c.issues.includes("repeated") && !existing[c.key]));
  const selected = candidates.filter(included);
  const setEdit = (key: string, patch: { title?: string; include?: boolean }) =>
    setEdits((e) => ({ ...e, [key]: { ...e[key], ...patch } }));
  const selectAll = (include: boolean) =>
    setEdits((e) => {
      const next = { ...e };
      for (const c of candidates) if (!blocked(c)) next[c.key] = { ...next[c.key], include };
      return next;
    });

  const createOption = (kind: "artists" | "albums") => async (text: string) => {
    const option = await (kind === "artists" ? createArtistAction : createAlbumAction)(
      workspace.id,
      text,
    );
    if (!option) {
      toast.error(t("common.errors.generic"));
      return null;
    }
    setOptions((o) => ({ ...o, [kind]: [...o[kind], option] }));
    return option;
  };

  const runImport = async () => {
    const chosen = selected;
    setPhase("importing");
    setProgress({ done: 0, total: chosen.length });
    let imported = 0;
    const failed: string[] = [];
    for (let i = 0; i < chosen.length; i += BATCH) {
      const batch = chosen.slice(i, i + BATCH);
      const inputs = batch.map((c) =>
        toSongInput(
          { ...c, title: titleOf(c) },
          {
            organizationId: workspace.id,
            artistIds,
            albumId,
            rightsStatus: rights,
            sourceNote: t("import.sourceNote", { source: c.source }),
          },
        ),
      );
      let result: Awaited<ReturnType<typeof importSongsAction>> | null = null;
      try {
        result = await importSongsAction(workspace.id, inputs);
      } catch {
        // Network or server failure: counted as failed below.
      }
      if (!result?.ok) {
        if (result?.error === "rateLimited") toast.error(t("common.errors.rateLimited"));
        else toast.error(t("common.errors.generic"));
        failed.push(...chosen.slice(i).map(titleOf));
        break;
      }
      result.results.forEach((r, j) => {
        if (r.ok) imported += 1;
        else failed.push(titleOf(batch[j]!));
      });
      setProgress({ done: Math.min(i + BATCH, chosen.length), total: chosen.length });
    }
    setOutcome({ imported, failed });
    setPhase("done");
  };

  const reset = () => {
    setFiles([]);
    setPasted("");
    setEdits({});
    setExisting({});
    setPhase("edit");
  };

  if (phase === "done") {
    return (
      <Card data-testid="import-done">
        <CardContent className="grid gap-4 pt-6">
          <p className="flex items-center gap-2 text-lg font-semibold text-success">
            <CheckCircle2Icon aria-hidden className="size-5" />
            {t("import.done", { count: outcome.imported, workspace: workspace.name })}
          </p>
          {outcome.failed.length ? (
            <Alert>
              <p>{t("import.failed", { count: outcome.failed.length })}</p>
              <ul className="mt-1 list-disc ps-5">
                {outcome.failed.slice(0, 20).map((title, i) => (
                  <li key={i}>{title}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Link href="/library" className={buttonVariants()} data-testid="import-open-library">
              {t("import.openLibrary")}
            </Link>
            <Button variant="secondary" onClick={reset}>
              {t("import.importMore")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const busy = phase === "importing";

  return (
    <div className="grid gap-6 pb-24">
      <Card>
        <CardContent className="grid gap-4 pt-6">
          <label
            htmlFor="import-files"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void addFiles(e.dataTransfer.files);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border-strong px-6 py-8 text-center transition-colors hover:bg-surface-hover",
              dragging && "border-accent bg-accent-soft",
            )}
          >
            <UploadIcon aria-hidden className="size-7 text-accent-text" />
            <span className="font-medium">{t("import.dropHere")}</span>
            <span className="text-sm text-text-muted">{t("import.fileTypes")}</span>
            <span className={buttonVariants({ variant: "secondary", size: "sm" })}>
              {t("import.chooseFiles")}
            </span>
            <input
              id="import-files"
              type="file"
              multiple
              accept={ACCEPT}
              className="sr-only"
              disabled={busy}
              data-testid="import-files"
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>

          {files.length ? (
            <ul className="grid gap-2" data-testid="import-file-list">
              {files.map((f) => (
                <FileRow
                  key={f.id}
                  file={f}
                  mode={mode}
                  count={candidates.filter((c) => c.sourceId === f.id).length}
                  onRemove={() => setFiles((prev) => prev.filter((p) => p.id !== f.id))}
                />
              ))}
            </ul>
          ) : null}

          <FormField id="import-paste" label={t("import.pasteLabel")} hint={t("import.pasteHint")}>
            {(aria) => (
              <Textarea
                {...aria}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder={t("import.pastePlaceholder")}
                rows={6}
                disabled={busy}
                data-testid="import-paste"
              />
            )}
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("import.details")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="import-split" label={t("import.split.label")} className="sm:col-span-2">
            {(aria) => (
              <Select value={mode} onValueChange={(v) => setMode(v as SplitMode)} disabled={busy}>
                <SelectTrigger {...aria} data-testid="import-split">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPLIT_MODES.map((m) => (
                    <SelectItem key={m} value={m}>
                      {t(`import.split.${m}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
          <FormField id="import-singers" label={t("import.singers")}>
            {(aria) => (
              <Combobox
                {...aria}
                multiple
                options={options.artists}
                value={artistIds}
                onChange={setArtistIds}
                onCreate={createOption("artists")}
                disabled={busy}
                labels={{
                  search: t("editor.search"),
                  empty: t("editor.noMatches"),
                  placeholder: t("editor.artistsPlaceholder"),
                  create: (name) => t("editor.createArtist", { name }),
                  remove: (name) => t("editor.remove", { name }),
                }}
              />
            )}
          </FormField>
          <FormField id="import-album" label={t("import.album")}>
            {(aria) => (
              <Combobox
                {...aria}
                options={options.albums}
                value={albumId}
                onChange={setAlbumId}
                onCreate={createOption("albums")}
                allowClear={t("editor.albumNone")}
                disabled={busy}
                labels={{
                  search: t("editor.search"),
                  empty: t("editor.noMatches"),
                  placeholder: t("editor.albumNone"),
                  create: (name) => t("editor.createAlbum", { name }),
                }}
              />
            )}
          </FormField>
          <FormField id="import-rights" label={t("import.rights")}>
            {(aria) => (
              <Select
                value={rights}
                onValueChange={(v) => setRights(v as RightsStatus)}
                disabled={busy}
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
        </CardContent>
      </Card>

      <section className="grid gap-3" aria-labelledby="import-preview">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="import-preview" className="text-lg font-semibold">
            {t("import.preview")}
          </h2>
          {candidates.length ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-text-secondary" data-testid="import-summary">
                {t("import.summary", { selected: selected.length, total: candidates.length })}
              </span>
              <Button size="sm" variant="ghost" onClick={() => selectAll(true)} disabled={busy}>
                {t("import.selectAll")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => selectAll(false)} disabled={busy}>
                {t("import.selectNone")}
              </Button>
            </div>
          ) : null}
        </div>
        {candidates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-text-secondary">
            {t("import.nothing")}
          </p>
        ) : (
          <ol className="grid gap-2" data-testid="import-candidates">
            {candidates.map((c) => (
              <CandidateRow
                key={c.key}
                candidate={c}
                title={titleOf(c)}
                included={included(c)}
                blocked={blocked(c)}
                existing={existing[c.key] ?? null}
                disabled={busy}
                onTitle={(title) => setEdit(c.key, { title })}
                onInclude={(include) => setEdit(c.key, { include })}
              />
            ))}
          </ol>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border bg-surface/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-3 px-4 py-3 sm:px-6">
          {busy ? (
            <span
              className="text-sm text-text-secondary"
              role="status"
              data-testid="import-progress"
            >
              {t("import.importing", progress)}
            </span>
          ) : null}
          <Button
            size="lg"
            onClick={() => void runImport()}
            disabled={selected.length === 0}
            loading={busy}
            data-testid="import-run"
          >
            {t("import.import", { count: selected.length })}
          </Button>
        </div>
      </div>
    </div>
  );
}

function FileRow({
  file,
  mode,
  count,
  onRemove,
}: {
  file: FileEntry;
  mode: SplitMode;
  count: number;
  onRemove: () => void;
}) {
  const t = useTranslations("import");
  const Icon = file.source?.kind === "pptx" ? PresentationIcon : FileTextIcon;
  const problem = file.error
    ? t(`errors.${file.error}`)
    : file.source?.legacyFont
      ? t("legacyFont")
      : null;
  return (
    <li
      className="grid gap-1 rounded-md border border-border bg-surface-sunken px-3 py-2"
      data-testid="import-file"
    >
      <div className="flex items-center gap-2">
        <Icon aria-hidden className="size-4 shrink-0 text-text-muted" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.name}</span>
        {file.source && !problem ? (
          <span className="text-xs text-text-muted">
            {t("songsFound", { count })}
            {mode === "auto" ? ` · ${t(`ruleShort.${chooseMode(file.source)}`)}` : ""}
          </span>
        ) : null}
        <IconButton size="icon-sm" label={t("removeFile", { name: file.name })} onClick={onRemove}>
          <XIcon />
        </IconButton>
      </div>
      {problem ? (
        <p
          className="flex items-start gap-1.5 text-sm text-warning"
          data-testid="import-file-error"
        >
          <AlertTriangleIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {problem}
        </p>
      ) : null}
    </li>
  );
}

function CandidateRow({
  candidate: c,
  title,
  included,
  blocked,
  existing,
  disabled,
  onTitle,
  onInclude,
}: {
  candidate: Candidate;
  title: string;
  included: boolean;
  blocked: boolean;
  existing: { id: string; title: string } | null;
  disabled: boolean;
  onTitle: (title: string) => void;
  onInclude: (include: boolean) => void;
}) {
  const t = useTranslations("import");
  const locale = useLocale();
  const sectionName = useSectionName();
  const order = c.order.map((i) => sectionShortCode(c.sections[i]!)).join(" ");
  const issues = [...(!title.trim() ? (["noTitle"] as const) : []), ...c.issues];
  return (
    <li
      className={cn(
        "grid gap-2 rounded-lg border border-border bg-surface p-3",
        !included && "opacity-70",
      )}
      data-testid="import-candidate"
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-2.5 size-4 shrink-0 accent-(--color-accent)"
          checked={included}
          disabled={blocked || disabled}
          onChange={(e) => onInclude(e.target.checked)}
          aria-label={t("include", { title: title || "…" })}
          data-testid="import-include"
        />
        <div className="grid min-w-0 flex-1 gap-1">
          <Input
            value={title}
            onChange={(e) => onTitle(e.target.value)}
            aria-label={t("titleLabel")}
            maxLength={200}
            disabled={disabled}
            className="h-9 font-medium"
            data-testid="import-title"
          />
          <p className="truncate text-xs text-text-muted">
            {t("from", { source: c.source })}
            {order ? ` · ${order}` : ""}
            {c.firstLine ? ` · ${c.firstLine}` : ""}
          </p>
          {issues.length || existing ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {issues.map((issue) => (
                <Badge key={issue} variant="warning" data-testid={`issue-${issue}`}>
                  {t(`issues.${issue}`)}
                </Badge>
              ))}
              {existing ? (
                <>
                  <Badge variant="warning" data-testid="issue-exists">
                    {t("issues.exists")}
                  </Badge>
                  <a
                    href={`/${locale}/songs/${existing.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-accent-text hover:underline"
                  >
                    {t("openExisting")}: {existing.title}
                    <ExternalLinkIcon aria-hidden className="size-3" />
                  </a>
                </>
              ) : null}
            </div>
          ) : null}
          {c.sections.length ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-text-secondary">
                {t("showLyrics")}
              </summary>
              <div className="mt-2 grid gap-3 rounded-md bg-surface-sunken p-3" lang={c.language}>
                {c.sections.map((s, i) => (
                  <div key={i}>
                    <p className="text-xs font-semibold text-text-muted">{sectionName(s)}</p>
                    <p className="whitespace-pre-line">{s.lyrics}</p>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </li>
  );
}
