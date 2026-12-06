"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CheckIcon,
  CopyIcon,
  GripVerticalIcon,
  MonitorPlayIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useRouter as useAppRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { SaveIndicator } from "@/components/forms/save-indicator";
import { useAutosave } from "@/components/songs/editor/use-autosave";
import { Button, buttonVariants, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { Link, useRouter } from "@/i18n/navigation";
import type { SlideLooks } from "@/lib/media/queries";
import { aspectId } from "@/lib/presentation/aspect";
import { readJson, writeJson } from "@/lib/presentation/channel";
import {
  initialLookId,
  lookOptions,
  previewAspects,
  previewTheme,
  studioThemeKey,
} from "@/lib/presentation/looks";
import { resolveTheme } from "@/lib/presentation/resolve";
import { themeSchema, type Aspect } from "@/lib/presentation/schema";
import { footerMetrics } from "@/lib/presentation/themes";
import { cn } from "@/lib/utils";
import {
  copyVerseListAction,
  deleteVerseListAction,
  loadVerseListAction,
  saveVerseListAction,
  type SaveVerseListResult,
} from "@/lib/verses/actions";
import { verseCapacity } from "@/lib/verses/layout";
import { MAX_VERSES, type VerseItem, type VerseList } from "@/lib/verses/schema";
import {
  buildVerseSlides,
  moveVerse,
  removeVerseAt,
  reorderVerse,
  resetLayout,
} from "@/lib/verses/slides";
import { splitPassage } from "@/lib/verses/split";

import { PREVIEW_ASPECTS, VerseSlidesPanel } from "./verse-slides-panel";

/** The look last picked for the verse preview on this computer (per workspace). */
const lookKey = (organizationId: string) => `mezmur.verses.look.${organizationId}`;

/** Verses being edited with an empty text are left out of saves until they have words again. */
const savable = (list: VerseList): VerseList => ({
  ...list,
  items: list.items.filter((v) => v.text.trim().length > 0),
});

export function VerseListEditor({
  initial,
  initialUpdatedAt,
  canEdit,
  looks,
}: {
  initial: VerseList;
  /** null for a list that hasn't been saved yet. */
  initialUpdatedAt: string | null;
  canEdit: boolean;
  /** The church's themes for the slide preview. */
  looks: SlideLooks;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  // The studio lives outside the localized routes.
  const appRouter = useAppRouter();
  const [list, setList] = useState(initial);
  const [saved, setSaved] = useState(initialUpdatedAt !== null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState<"verses" | "slides">("verses");
  const [studioLook, setStudioLook] = useState<unknown>(null);
  const [lookId, setLookId] = useState<string | null>(null);
  const [aspect, setAspect] = useState<Aspect>(PREVIEW_ASPECTS[0]!);
  const [deleting, startDelete] = useTransition();
  const [copying, startCopy] = useTransition();
  const updatedAt = useRef(initialUpdatedAt);
  const force = useRef(false);

  // The preview's look: what the studio on this computer shows, a church theme or a
  // built-in one, on the chosen screen shape.
  const orgId = list.organizationId;
  useEffect(() => {
    const studio = themeSchema.safeParse(readJson(window.localStorage, studioThemeKey(orgId)));
    /* eslint-disable react-hooks/set-state-in-effect -- browser storage is read after hydration */
    if (studio.success) {
      setStudioLook(studio.data);
      setAspect(
        previewAspects(PREVIEW_ASPECTS, studio.data).find(
          (a) => aspectId(a) === aspectId(studio.data.aspect),
        )!,
      );
    }
    setLookId(readJson<string>(window.localStorage, lookKey(orgId)));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [orgId]);
  const options = useMemo(
    () =>
      lookOptions({
        studio: studioLook,
        themes: looks.themes,
        defaultThemeId: looks.defaultThemeId,
      }),
    [studioLook, looks.themes, looks.defaultThemeId],
  );
  const studioTheme = options.find((o) => o.kind === "studio")?.theme ?? null;
  const look = initialLookId(options, lookId);
  const theme = useMemo(
    () =>
      resolveTheme(
        previewTheme(
          options.find((o) => o.id === look)!,
          aspect,
          studioTheme,
        ),
        looks.uploads,
      ),
    [options, look, aspect, studioTheme, looks.uploads],
  );
  const footerReserve = theme.footer.enabled && looks.logoText ? footerMetrics(theme).reserve : 0;
  const chooseLook = (id: string) => {
    setLookId(id);
    writeJson(window.localStorage, lookKey(orgId), id);
  };

  const value = useMemo(() => savable(list), [list]);
  const slides = useMemo(
    () =>
      buildVerseSlides(value.items, {
        mode: list.slideMode,
        versesPerSlide: list.versesPerSlide,
        capacity: verseCapacity(aspect, { safeArea: theme.safeArea, footerReserve }),
      }),
    [value.items, list.slideMode, list.versesPerSlide, aspect, theme.safeArea, footerReserve],
  );
  const save = useCallback(
    (v: VerseList): Promise<SaveVerseListResult> =>
      saveVerseListAction(v, updatedAt.current, force.current),
    [],
  );
  const onSaved = useCallback(
    (result: Extract<SaveVerseListResult, { ok: true }>) => {
      updatedAt.current = result.updatedAt;
      force.current = false;
      if (!saved) {
        setSaved(true);
        window.history.replaceState(null, "", `/${locale}/verses/${result.id}`);
      }
    },
    [locale, saved],
  );
  const { status, flush, retry, markSaved } = useAutosave({
    value,
    save,
    onSaved,
    canSave: canEdit && value.title.trim().length > 0,
    initiallySaved: initialUpdatedAt !== null,
  });

  const updateItem = (id: string, patch: Partial<VerseItem>) =>
    setList((l) => ({ ...l, items: l.items.map((v) => (v.id === id ? { ...v, ...patch } : v)) }));
  const move = (from: number, to: number) =>
    setList((l) => ({ ...l, items: reorderVerse(l.items, from, to) }));
  const removeItem = (id: string) => {
    setList((l) => ({
      ...l,
      items: removeVerseAt(
        l.items,
        l.items.findIndex((v) => v.id === id),
      ),
    }));
    if (editingId === id) setEditingId(null);
    toast.success(t("verses.list.removed"));
  };

  const loadTheirs = async () => {
    const latest = await loadVerseListAction(list.id);
    if (!latest) return void toast.error(t("common.errors.generic"));
    setList(latest.list);
    updatedAt.current = latest.updatedAt;
    markSaved(savable(latest.list));
  };
  const keepMine = () => {
    force.current = true;
    void retry();
  };

  const remove = () =>
    startDelete(async () => {
      const result = await deleteVerseListAction(list.id);
      if (!result.ok) return void toast.error(t("common.errors.generic"));
      toast.success(t("verses.deleted"));
      router.push("/verses");
    });
  const present = async () => {
    // The studio loads the list as saved: save what's on screen first.
    if (canEdit) await flush();
    appRouter.push(`/studio/quick?verses=${list.id}`);
  };
  const copy = () =>
    startCopy(async () => {
      if (canEdit) await flush();
      const result = await copyVerseListAction(
        list.id,
        t("verses.copyOf", { title: list.title.trim() }),
      );
      if (!result.ok) return void toast.error(t("common.errors.generic"));
      toast.success(t("verses.copied"));
      router.push(`/verses/${result.id}`);
    });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = list.items.map((v) => v.id);
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <div className="grid gap-6" data-testid="verse-editor">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/verses" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeftIcon aria-hidden />
          {t("verses.back")}
        </Link>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {canEdit ? (
            <SaveIndicator
              status={status}
              onRetry={() => void flush()}
              labels={{ notAllowed: t("verses.readOnly"), needsTitle: t("verses.needsTitle") }}
            />
          ) : null}
          {saved ? (
            <Button variant="secondary" onClick={() => void present()} data-testid="verse-present">
              <MonitorPlayIcon aria-hidden />
              {t("verses.present")}
            </Button>
          ) : null}
        </div>
      </div>

      {status === "conflict" ? (
        <Alert>
          <div className="grid gap-3">
            <p>{t("verses.conflict")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void loadTheirs()}>
                {t("verses.conflictReload")}
              </Button>
              <Button size="sm" onClick={keepMine}>
                {t("verses.conflictOverwrite")}
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}
      {!canEdit ? <Alert variant="info">{t("verses.readOnly")}</Alert> : null}

      <section className="rounded-lg border border-border bg-surface p-4 sm:p-6">
        <FormField id="verse-list-title" label={t("verses.listTitle")}>
          {(aria) => (
            <Input
              {...aria}
              value={list.title}
              onChange={(e) => setList((l) => ({ ...l, title: e.target.value }))}
              placeholder={t("verses.listTitlePlaceholder")}
              maxLength={160}
              readOnly={!canEdit}
              className="text-lg font-semibold"
              data-testid="verse-list-title"
            />
          )}
        </FormField>
      </section>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="verses" data-testid="tab-verses">
            {t("verses.list.heading")}
            <span className="ms-1.5 text-text-muted tabular-nums">{list.items.length}</span>
          </TabsTrigger>
          <TabsTrigger value="slides" data-testid="tab-slides">
            {t("verses.slides.tab")}
            <span className="ms-1.5 text-text-muted tabular-nums">{slides.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="verses" className="mt-6 grid gap-6">
          {canEdit ? (
            <AddPassage
              remaining={MAX_VERSES - list.items.length}
              onAdd={(verses) => setList((l) => ({ ...l, items: [...l.items, ...verses] }))}
            />
          ) : null}

          <section className="grid gap-3" aria-labelledby="verses-heading">
            <h2 id="verses-heading" className="flex items-baseline gap-2 text-lg font-semibold">
              {t("verses.list.heading")}
              <span className="text-sm font-normal text-text-muted" data-testid="verse-count">
                {t("verses.verseCount", { count: list.items.length })}
              </span>
            </h2>
            {list.items.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-text-secondary">
                {t("verses.list.empty")}
              </p>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={onDragEnd}
              >
                <SortableContext
                  items={list.items.map((v) => v.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <ol className="grid gap-2" data-testid="verse-items">
                    {list.items.map((verse, index) => (
                      <VerseRow
                        key={verse.id}
                        verse={verse}
                        index={index}
                        count={list.items.length}
                        canEdit={canEdit}
                        editing={editingId === verse.id}
                        onEdit={() => setEditingId(editingId === verse.id ? null : verse.id)}
                        onChange={(patch) => updateItem(verse.id, patch)}
                        onMove={(to) => move(index, to)}
                        onRemove={() => removeItem(verse.id)}
                      />
                    ))}
                  </ol>
                </SortableContext>
              </DndContext>
            )}
          </section>
        </TabsContent>

        <TabsContent value="slides" className="mt-6">
          <VerseSlidesPanel
            listId={list.id}
            verses={value.items}
            slides={slides}
            mode={list.slideMode}
            versesPerSlide={list.versesPerSlide}
            aspect={aspect}
            aspects={previewAspects(PREVIEW_ASPECTS, studioTheme)}
            looks={options}
            lookId={look}
            theme={theme}
            logoText={looks.logoText}
            canEdit={canEdit}
            onModeChange={(slideMode) => setList((l) => ({ ...l, slideMode }))}
            onVersesPerSlideChange={(versesPerSlide) => setList((l) => ({ ...l, versesPerSlide }))}
            onAspectChange={setAspect}
            onLookChange={chooseLook}
            onMove={(verseId, direction) =>
              setList((l) => ({ ...l, items: moveVerse(l.items, slides, verseId, direction) }))
            }
            onReset={() => setList((l) => ({ ...l, items: resetLayout(l.items) }))}
          />
        </TabsContent>
      </Tabs>

      {saved ? (
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          {canEdit ? (
            <Button variant="secondary" onClick={copy} loading={copying} data-testid="verse-copy">
              <CopyIcon aria-hidden />
              {t("verses.copy")}
            </Button>
          ) : null}
          {canEdit ? (
            <Button
              variant="ghost"
              className="text-danger"
              onClick={() => setConfirmDelete(true)}
              data-testid="verse-delete-list"
            >
              <Trash2Icon aria-hidden />
              {t("verses.deleteList")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("verses.deleteConfirm")}
        description={t("verses.deleteBody")}
        confirmLabel={t("verses.deleteList")}
        cancelLabel={t("common.cancel")}
        destructive
        pending={deleting}
        onConfirm={remove}
      />
    </div>
  );
}

/** "Add verses": a reference plus typed or pasted text, split into verses as you type. */
function AddPassage({
  remaining,
  onAdd,
}: {
  remaining: number;
  onAdd: (verses: VerseItem[]) => void;
}) {
  const t = useTranslations("verses");
  const [reference, setReference] = useState("");
  const [text, setText] = useState("");
  const referenceRef = useRef<HTMLInputElement>(null);
  const result = useMemo(() => splitPassage(reference, text), [reference, text]);
  const count = result.verses.length;
  const tooMany = count > remaining;

  const add = () => {
    if (!count || tooMany) return;
    onAdd(
      result.verses.map((v) => ({
        id: crypto.randomUUID(),
        reference: v.reference.slice(0, 120),
        verseNumber: v.number,
        text: v.text.slice(0, 4000),
        breakBefore: "auto" as const,
      })),
    );
    toast.success(t("add.added", { count }));
    setReference("");
    setText("");
    referenceRef.current?.focus();
  };

  return (
    <section
      className="grid gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6"
      aria-labelledby="add-verses-heading"
      data-testid="verse-add-form"
    >
      <h2 id="add-verses-heading" className="text-lg font-semibold">
        {t("add.heading")}
      </h2>
      <FormField id="verse-reference" label={t("add.reference")}>
        {(aria) => (
          <Input
            {...aria}
            ref={referenceRef}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={t("add.referencePlaceholder")}
            maxLength={120}
            className="sm:max-w-sm"
            data-testid="verse-reference"
          />
        )}
      </FormField>
      <FormField id="verse-text" label={t("add.text")} hint={t("add.textHelp")}>
        {(aria) => (
          <Textarea
            {...aria}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("add.textPlaceholder")}
            rows={6}
            maxLength={40000}
            lang="am"
            className="leading-relaxed"
            data-testid="verse-text"
          />
        )}
      </FormField>

      {count > 0 ? (
        <div className="grid gap-2 rounded-md bg-surface-sunken p-3" data-testid="verse-preview">
          <p className="text-sm font-medium" data-testid="verse-preview-count">
            {t("add.found", { count })}
          </p>
          <ol className="grid max-h-56 gap-1.5 overflow-y-auto pe-1 text-sm">
            {result.verses.map((v, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-24 shrink-0 truncate font-medium text-text-secondary">
                  {v.reference || t("list.noReference")}
                </span>
                <span lang="am" className="line-clamp-2 min-w-0">
                  {v.number !== null ? (
                    <sup className="me-1 text-xs font-semibold text-accent-text">{v.number}</sup>
                  ) : null}
                  {v.text}
                </span>
              </li>
            ))}
          </ol>
          {result.mismatch ? (
            <p className="flex items-start gap-2 text-sm text-warning" data-testid="verse-mismatch">
              <AlertTriangleIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("add.mismatch", result.mismatch)}
            </p>
          ) : null}
          {tooMany ? (
            <p className="text-sm text-danger">{t("add.full", { max: MAX_VERSES })}</p>
          ) : null}
        </div>
      ) : null}

      <div>
        <Button onClick={add} disabled={!count || tooMany} data-testid="verse-add">
          <PlusIcon aria-hidden />
          {t("add.submit")}
        </Button>
      </div>
    </section>
  );
}

function VerseRow({
  verse,
  index,
  count,
  canEdit,
  editing,
  onEdit,
  onChange,
  onMove,
  onRemove,
}: {
  verse: VerseItem;
  index: number;
  count: number;
  canEdit: boolean;
  editing: boolean;
  onEdit: () => void;
  onChange: (patch: Partial<VerseItem>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("verses");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: verse.id,
    disabled: !canEdit,
  });
  const name = verse.reference || t("list.noReference");

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid gap-3 rounded-lg border border-border bg-surface p-3",
        isDragging && "relative z-10 shadow-lg",
      )}
      data-testid="verse-row"
    >
      {/* On phones the buttons get their own row so the verse text keeps the full width. */}
      <div className="flex flex-wrap items-start gap-x-2 sm:flex-nowrap">
        {canEdit ? (
          <button
            type="button"
            className="mt-0.5 flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-text-muted hover:bg-surface-hover active:cursor-grabbing"
            aria-label={t("list.drag", { reference: name })}
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon aria-hidden className="size-4" />
          </button>
        ) : null}
        <div className="grid min-w-0 flex-1 gap-0.5 py-1">
          <p
            className="text-sm font-semibold text-text-secondary"
            data-testid="verse-row-reference"
          >
            {name}
          </p>
          <p lang="am" className={cn("leading-relaxed", !editing && "line-clamp-2")}>
            {verse.verseNumber !== null ? (
              <sup className="me-1 text-xs font-semibold text-accent-text">{verse.verseNumber}</sup>
            ) : null}
            <span data-testid="verse-row-text">{verse.text}</span>
          </p>
        </div>
        {canEdit ? (
          <div className="flex w-full shrink-0 items-center justify-end sm:w-auto">
            <IconButton
              size="icon-sm"
              label={t("list.moveUp", { reference: name })}
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
            >
              <ArrowUpIcon />
            </IconButton>
            <IconButton
              size="icon-sm"
              label={t("list.moveDown", { reference: name })}
              disabled={index === count - 1}
              onClick={() => onMove(index + 1)}
            >
              <ArrowDownIcon />
            </IconButton>
            <IconButton
              size="icon-sm"
              label={t("list.edit", { reference: name })}
              onClick={onEdit}
              aria-pressed={editing}
              data-testid="verse-row-edit"
            >
              <PencilIcon />
            </IconButton>
            <IconButton
              size="icon-sm"
              label={t("list.remove", { reference: name })}
              onClick={onRemove}
              data-testid="verse-row-remove"
            >
              <Trash2Icon />
            </IconButton>
          </div>
        ) : null}
      </div>

      {editing ? (
        <div className="grid gap-3 border-t border-border pt-3" data-testid="verse-row-form">
          <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
            <FormField id={`${verse.id}-reference`} label={t("add.reference")}>
              {(aria) => (
                <Input
                  {...aria}
                  value={verse.reference}
                  onChange={(e) => onChange({ reference: e.target.value })}
                  maxLength={120}
                  data-testid="verse-edit-reference"
                />
              )}
            </FormField>
            <FormField id={`${verse.id}-number`} label={t("list.number")}>
              {(aria) => (
                <Input
                  {...aria}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  value={verse.verseNumber ?? ""}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    onChange({ verseNumber: Number.isFinite(n) && n >= 1 && n <= 999 ? n : null });
                  }}
                  data-testid="verse-edit-number"
                />
              )}
            </FormField>
          </div>
          <FormField id={`${verse.id}-text`} label={t("add.text")}>
            {(aria) => (
              <Textarea
                {...aria}
                value={verse.text}
                onChange={(e) => onChange({ text: e.target.value })}
                rows={3}
                maxLength={4000}
                lang="am"
                data-testid="verse-edit-text"
              />
            )}
          </FormField>
          <div>
            <Button size="sm" variant="secondary" onClick={onEdit} data-testid="verse-edit-done">
              <CheckIcon aria-hidden />
              {t("list.done")}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
