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
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  CopyIcon,
  FileTextIcon,
  GripVerticalIcon,
  MegaphoneIcon,
  MonitorPlayIcon,
  MusicIcon,
  PlusIcon,
  SearchIcon,
  SquareIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react";
import { useRouter as useAppRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { SaveIndicator } from "@/components/forms/save-indicator";
import { OfflineDownload } from "@/components/offline/offline-download";
import { useSectionName } from "@/components/songs/section-name";
import { useAutosave } from "@/components/songs/editor/use-autosave";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { Link, useRouter } from "@/i18n/navigation";
import {
  deleteServiceAction,
  loadServiceAction,
  saveServiceAction,
  songChoicesAction,
  type SaveServiceResult,
  type SongChoices,
} from "@/lib/services/actions";
import type { SongInfo } from "@/lib/services/queries";
import {
  duplicateItem,
  emptyItem,
  MAX_SERVICE_ITEMS,
  type Service,
  type ServiceItem,
  type ServiceItemKind,
} from "@/lib/services/schema";
import { deleteDraft, getDraft, putDraft, type OfflineDraft } from "@/lib/offline/store";
import { moveItem } from "@/lib/songs/arrangement";
import type { SectionType } from "@/lib/songs/sections";
import { studioSearchAction, type StudioSearchResult } from "@/lib/studio/actions";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<ServiceItemKind, LucideIcon> = {
  song: MusicIcon,
  custom: FileTextIcon,
  scripture: BookOpenIcon,
  announcement: MegaphoneIcon,
  blank: SquareIcon,
};

/** Items the database would refuse (their song was deleted or hidden) are left out of saves. */
function savable(service: Service, songs: Record<string, SongInfo>): Service {
  return {
    ...service,
    items: service.items.filter((i) => i.kind !== "song" || (i.songId && songs[i.songId])),
  };
}

export function Planner({
  initial,
  initialUpdatedAt,
  initialSongs,
  canEdit,
  themes = [],
}: {
  initial: Service;
  /** null for a service that hasn't been saved yet. */
  initialUpdatedAt: string | null;
  initialSongs: Record<string, SongInfo>;
  canEdit: boolean;
  /** The church's saved themes (choosable per item). */
  themes?: { id: string; name: string }[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  // The studio lives outside the localized routes.
  const appRouter = useAppRouter();
  const [service, setService] = useState(initial);
  const [songs, setSongs] = useState(initialSongs);
  const [saved, setSaved] = useState(initialUpdatedAt !== null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const updatedAt = useRef(initialUpdatedAt);
  const [lastSavedAt, setLastSavedAt] = useState(initialUpdatedAt);
  const force = useRef(false);
  // Offline edits (Spec §9.8): saved when the connection returns; if the server has a newer
  // version by then, the server wins and the offline edits are kept as a draft.
  const editedOffline = useRef(false);
  const [draft, setDraft] = useState<OfflineDraft | null>(null);

  const value = useMemo(() => savable(service, songs), [service, songs]);
  const save = useCallback(
    (v: Service): Promise<SaveServiceResult> =>
      saveServiceAction(v, updatedAt.current, force.current),
    [],
  );
  const onSaved = useCallback(
    (result: Extract<SaveServiceResult, { ok: true }>) => {
      updatedAt.current = result.updatedAt;
      setLastSavedAt(result.updatedAt);
      force.current = false;
      if (!saved) {
        setSaved(true);
        // Keep editing in place; the address now points at the saved service.
        window.history.replaceState(null, "", `/${locale}/services/${result.id}`);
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

  const update = (patch: Partial<Service>) => setService((s) => ({ ...s, ...patch }));
  const updateItem = (id: string, patch: Partial<ServiceItem>) =>
    setService((s) => ({
      ...s,
      items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));
  const addItem = (item: ServiceItem) =>
    setService((s) =>
      s.items.length >= MAX_SERVICE_ITEMS ? s : { ...s, items: [...s.items, item] },
    );
  const move = (from: number, to: number) =>
    setService((s) => ({ ...s, items: moveItem(s.items, from, to) }));

  const loadTheirs = async () => {
    const latest = await loadServiceAction(service.id);
    if (!latest) return void toast.error(t("common.errors.generic"));
    setService(latest.service);
    setSongs(latest.songs);
    updatedAt.current = latest.updatedAt;
    setLastSavedAt(latest.updatedAt);
    markSaved(savable(latest.service, latest.songs));
  };

  useEffect(() => {
    void getDraft(initial.id).then((d) => d && setDraft(d));
  }, [initial.id]);

  useEffect(() => {
    if (status === "offline") editedOffline.current = true;
    else if (status === "saved" && editedOffline.current) {
      editedOffline.current = false;
      toast.success(t("offline.syncSaved"));
    } else if (status === "conflict" && editedOffline.current) {
      editedOffline.current = false;
      const kept: OfflineDraft = {
        serviceId: service.id,
        service,
        savedAt: new Date().toISOString(),
      };
      void putDraft(kept)
        .catch(() => undefined)
        .then(() => {
          setDraft(kept);
          return loadTheirs();
        });
    }
    // Reacts to status changes only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const restoreDraft = () => {
    if (!draft) return;
    force.current = true;
    setService(draft.service);
    void deleteDraft(draft.serviceId);
    setDraft(null);
    toast.success(t("offline.draftRestored"));
  };
  const discardDraft = () => {
    if (!draft) return;
    void deleteDraft(draft.serviceId);
    setDraft(null);
    toast.success(t("offline.draftDiscarded"));
  };
  const keepMine = () => {
    force.current = true;
    void retry();
  };

  const remove = () =>
    startDelete(async () => {
      const result = await deleteServiceAction(service.id);
      if (!result.ok) return void toast.error(t("common.errors.generic"));
      toast.success(t("planner.deleted"));
      router.push("/services");
    });

  const present = async () => {
    // Make sure the studio loads what's on screen.
    if (canEdit) await flush();
    appRouter.push(`/studio/${service.id}`);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = service.items.map((i) => i.id);
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <div className="grid gap-6" data-testid="planner">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/services"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
          aria-label={t("planner.back")}
        >
          <ArrowLeftIcon aria-hidden />
          {t("planner.back")}
        </Link>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {canEdit ? (
            <SaveIndicator
              status={status}
              onRetry={() => void flush()}
              labels={{
                notAllowed: t("planner.readOnly"),
                needsTitle: t("planner.needsTitle"),
              }}
            />
          ) : null}
          {saved ? <OfflineDownload serviceId={service.id} updatedAt={lastSavedAt} /> : null}
          {saved ? (
            <Button
              variant="secondary"
              onClick={() => void present()}
              data-testid="planner-present"
            >
              <MonitorPlayIcon aria-hidden />
              {t("planner.present")}
            </Button>
          ) : null}
        </div>
      </div>

      {draft ? (
        <Alert variant="info">
          <div className="grid gap-2" data-testid="offline-draft">
            <p className="font-medium">{t("offline.draftTitle")}</p>
            <p>{t("offline.draftBody")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={restoreDraft} data-testid="draft-restore">
                {t("offline.draftRestore")}
              </Button>
              <Button size="sm" variant="ghost" onClick={discardDraft}>
                {t("offline.draftDiscard")}
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}
      {status === "conflict" && !draft ? (
        <Alert>
          <div className="grid gap-3">
            <p>{t("planner.conflict")}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void loadTheirs()}>
                {t("planner.conflictReload")}
              </Button>
              <Button size="sm" onClick={keepMine} data-testid="conflict-overwrite">
                {t("planner.conflictOverwrite")}
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}
      {!canEdit ? <Alert variant="info">{t("planner.readOnly")}</Alert> : null}

      <section className="grid gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <FormField id="service-title" label={t("planner.title")}>
            {(aria) => (
              <Input
                {...aria}
                value={service.title}
                onChange={(e) => update({ title: e.target.value })}
                placeholder={t("planner.titlePlaceholder")}
                maxLength={160}
                readOnly={!canEdit}
                className="text-lg font-semibold"
                data-testid="service-title"
              />
            )}
          </FormField>
          <FormField id="service-date" label={t("planner.date")}>
            {(aria) => (
              <Input
                {...aria}
                type="date"
                value={service.date}
                onChange={(e) => update({ date: e.target.value })}
                readOnly={!canEdit}
                data-testid="service-date"
              />
            )}
          </FormField>
        </div>
        <FormField id="service-notes" label={t("planner.notes")}>
          {(aria) => (
            <Textarea
              {...aria}
              value={service.notes}
              onChange={(e) => update({ notes: e.target.value })}
              maxLength={4000}
              rows={2}
              readOnly={!canEdit}
            />
          )}
        </FormField>
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            variant={service.status === "ready" ? "success" : "neutral"}
            data-testid="service-status"
          >
            {t(`services.status.${service.status}`)}
          </Badge>
          {canEdit ? (
            <Button
              size="sm"
              variant={service.status === "ready" ? "ghost" : "secondary"}
              onClick={() => update({ status: service.status === "ready" ? "draft" : "ready" })}
              data-testid="toggle-ready"
            >
              <CheckCircle2Icon aria-hidden />
              {service.status === "ready" ? t("planner.markDraft") : t("planner.markReady")}
            </Button>
          ) : null}
        </div>
      </section>

      <section className="grid gap-3" aria-labelledby="order-heading">
        <h2 id="order-heading" className="text-lg font-semibold">
          {t("planner.items")}
        </h2>
        {service.items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-text-secondary">
            {t("planner.emptyItems")}
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext
              items={service.items.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <ol className="grid gap-2" data-testid="service-items">
                {service.items.map((item, index) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    index={index}
                    count={service.items.length}
                    song={item.songId ? songs[item.songId] : undefined}
                    organizationId={service.organizationId}
                    canEdit={canEdit}
                    themes={themes}
                    onChange={(patch) => updateItem(item.id, patch)}
                    onMove={(to) => move(index, to)}
                    onDuplicate={() =>
                      setService((s) => {
                        if (s.items.length >= MAX_SERVICE_ITEMS) return s;
                        const items = [...s.items];
                        items.splice(index + 1, 0, duplicateItem(item));
                        return { ...s, items };
                      })
                    }
                    onRemove={() =>
                      setService((s) => ({ ...s, items: s.items.filter((i) => i.id !== item.id) }))
                    }
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2" data-testid="add-items">
            <span className="text-sm text-text-muted">{t("planner.add")}:</span>
            <Button size="sm" onClick={() => setPickerOpen(true)} data-testid="add-song">
              <MusicIcon aria-hidden />
              {t("planner.addSong")}
            </Button>
            {(["custom", "scripture", "announcement", "blank"] as const).map((kind) => {
              const Icon = KIND_ICON[kind];
              const label = {
                custom: "addCustom",
                scripture: "addScripture",
                announcement: "addAnnouncement",
                blank: "addBlank",
              } as const;
              return (
                <Button
                  key={kind}
                  size="sm"
                  variant="secondary"
                  onClick={() => addItem(emptyItem(kind))}
                  data-testid={`add-${kind}`}
                >
                  <Icon aria-hidden />
                  {t(`planner.${label[kind]}`)}
                </Button>
              );
            })}
          </div>
        ) : null}
      </section>

      {canEdit && saved ? (
        <div className="flex justify-end border-t border-border pt-4">
          <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
            <Trash2Icon aria-hidden />
            {t("planner.deleteService")}
          </Button>
        </div>
      ) : null}

      <SongPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        organizationId={service.organizationId}
        onPick={(song) => {
          setSongs((s) => ({ ...s, [song.id]: song }));
          addItem(emptyItem("song", song.id));
          setPickerOpen(false);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("planner.deleteConfirm")}
        description={t("planner.deleteBody")}
        confirmLabel={t("planner.deleteService")}
        cancelLabel={t("common.cancel")}
        destructive
        pending={deleting}
        onConfirm={remove}
      />
    </div>
  );
}

function ItemCard({
  item,
  index,
  count,
  song,
  organizationId,
  canEdit,
  themes,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  item: ServiceItem;
  index: number;
  count: number;
  song: SongInfo | undefined;
  organizationId: string;
  canEdit: boolean;
  themes: { id: string; name: string }[];
  onChange: (patch: Partial<ServiceItem>) => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !canEdit,
  });
  const Icon = KIND_ICON[item.kind];
  const kindLabel = t(`planner.kinds.${item.kind}`);
  const name =
    item.kind === "song"
      ? (song?.title ?? t("planner.missingSong"))
      : item.title || item.reference || kindLabel;
  const field = (key: "title" | "text" | "reference", label: string, multiline = false) => {
    const id = `${item.id}-${key}`;
    return (
      <FormField id={id} label={label}>
        {(aria) =>
          multiline ? (
            <Textarea
              {...aria}
              value={item[key]}
              onChange={(e) => onChange({ [key]: e.target.value })}
              rows={3}
              maxLength={8000}
              readOnly={!canEdit}
              data-testid={`item-${key}`}
            />
          ) : (
            <Input
              {...aria}
              value={item[key]}
              onChange={(e) => onChange({ [key]: e.target.value })}
              maxLength={200}
              readOnly={!canEdit}
              placeholder={key === "reference" ? t("planner.referencePlaceholder") : undefined}
              data-testid={`item-${key}`}
            />
          )
        }
      </FormField>
    );
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4",
        isDragging && "relative z-10 shadow-lg",
      )}
      data-testid="service-item"
      data-kind={item.kind}
    >
      <div className="flex items-center gap-2">
        {canEdit ? (
          <button
            type="button"
            className="flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-text-muted hover:bg-surface-hover active:cursor-grabbing"
            aria-label={`${t("planner.drag")}: ${name}`}
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon aria-hidden className="size-4" />
          </button>
        ) : null}
        <span className="w-6 text-right text-sm text-text-muted tabular-nums">{index + 1}.</span>
        <Icon aria-hidden className="size-4 shrink-0 text-accent-text" />
        <span className="min-w-0 flex-1 truncate font-medium" data-testid="item-name">
          {name}
        </span>
        <Badge>{kindLabel}</Badge>
        {canEdit ? (
          <div className="flex items-center">
            <IconButton
              size="icon-sm"
              label={t("studio.moveUp", { title: name })}
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
            >
              <ArrowUpIcon />
            </IconButton>
            <IconButton
              size="icon-sm"
              label={t("studio.moveDown", { title: name })}
              disabled={index === count - 1}
              onClick={() => onMove(index + 1)}
            >
              <ArrowDownIcon />
            </IconButton>
            <IconButton
              size="icon-sm"
              label={`${t("planner.duplicate")}: ${name}`}
              onClick={onDuplicate}
            >
              <CopyIcon />
            </IconButton>
            <IconButton size="icon-sm" label={`${t("planner.remove")}: ${name}`} onClick={onRemove}>
              <Trash2Icon />
            </IconButton>
          </div>
        ) : null}
      </div>

      {item.kind === "song" && song ? (
        <SongPart
          item={item}
          organizationId={organizationId}
          canEdit={canEdit}
          onChange={onChange}
        />
      ) : null}
      {item.kind === "song" && !song ? (
        <p className="text-sm text-warning">{t("planner.missingSong")}</p>
      ) : null}
      {item.kind === "custom" || item.kind === "announcement" ? (
        <div className="grid gap-3">
          {field("title", t("planner.itemTitle"))}
          {field("text", t("planner.itemText"), true)}
        </div>
      ) : null}
      {item.kind === "scripture" ? (
        <div className="grid gap-3">
          {field("reference", t("planner.reference"))}
          {field("text", t("planner.itemText"), true)}
        </div>
      ) : null}
      {themes.length ? (
        <FormField id={`${item.id}-theme`} label={t("planner.theme")}>
          {(aria) => (
            <Select
              value={item.themeId ?? "none"}
              onValueChange={(v) => onChange({ themeId: v === "none" ? null : v })}
              disabled={!canEdit}
            >
              <SelectTrigger {...aria} className="h-8 text-sm sm:max-w-sm" data-testid="item-theme">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("planner.themeDefault")}</SelectItem>
                {themes.map((th) => (
                  <SelectItem key={th.id} value={th.id}>
                    {th.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      ) : null}
      <FormField id={`${item.id}-notes`} label={t("planner.itemNotes")}>
        {(aria) => (
          <Input
            {...aria}
            value={item.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
            placeholder={t("planner.itemNotesPlaceholder")}
            maxLength={2000}
            readOnly={!canEdit}
            className="h-8 text-sm"
          />
        )}
      </FormField>
    </li>
  );
}

const choiceCache = new Map<string, Promise<SongChoices>>();

/** "What to sing": the church's usual order, a saved singing order, or one section only. */
function SongPart({
  item,
  organizationId,
  canEdit,
  onChange,
}: {
  item: ServiceItem;
  organizationId: string;
  canEdit: boolean;
  onChange: (patch: Partial<ServiceItem>) => void;
}) {
  const t = useTranslations("planner");
  const sectionName = useSectionName();
  const [choices, setChoices] = useState<SongChoices | null>(null);
  const songId = item.songId!;

  useEffect(() => {
    let alive = true;
    const key = `${organizationId}:${songId}`;
    let promise = choiceCache.get(key);
    if (!promise) {
      promise = songChoicesAction(songId, organizationId);
      choiceCache.set(key, promise);
    }
    void promise.then((c) => alive && setChoices(c));
    return () => {
      alive = false;
    };
  }, [songId, organizationId]);

  const value = item.sectionId
    ? `sec:${item.sectionId}`
    : item.arrangementId
      ? `arr:${item.arrangementId}`
      : "default";
  const onValue = (v: string) =>
    onChange(
      v.startsWith("sec:")
        ? { sectionId: v.slice(4), arrangementId: null }
        : v.startsWith("arr:")
          ? { arrangementId: v.slice(4), sectionId: null }
          : { arrangementId: null, sectionId: null },
    );
  const arrangements = choices?.arrangements.filter((a) => !a.isDefault) ?? [];

  return (
    <FormField id={`${item.id}-part`} label={t("part")}>
      {(aria) => (
        <Select value={value} onValueChange={onValue} disabled={!canEdit || !choices}>
          <SelectTrigger {...aria} className="sm:max-w-sm" data-testid="item-part">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">{t("wholeSong")}</SelectItem>
            {arrangements.length ? (
              <SelectGroup>
                <SelectLabel>{t("arrangement")}</SelectLabel>
                {arrangements.map((a) => (
                  <SelectItem key={a.id} value={`arr:${a.id}`}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ) : null}
            {choices?.sections.length ? (
              <SelectGroup>
                <SelectLabel>{t("onlySectionGroup")}</SelectLabel>
                {choices.sections.map((s) => (
                  <SelectItem key={s.id} value={`sec:${s.id}`}>
                    {t("onlySection", {
                      section: sectionName({
                        type: s.type as SectionType,
                        number: s.number,
                        label: s.label,
                      }),
                    })}
                  </SelectItem>
                ))}
              </SelectGroup>
            ) : null}
            {/* Keep a value that is still loading selectable so the trigger shows it. */}
            {!choices && value !== "default" ? <SelectItem value={value}>…</SelectItem> : null}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
}

function SongPicker({
  open,
  onOpenChange,
  organizationId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  onPick: (song: SongInfo) => void;
}) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StudioSearchResult[]>([]);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      startTransition(async () =>
        setResults(await studioSearchAction(query.trim(), organizationId)),
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [open, query, organizationId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common.close")} className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("planner.chooseSong")}</DialogTitle>
          <DialogDescription className="sr-only">{t("planner.searchSongs")}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          <Input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("planner.searchSongs")}
            aria-label={t("planner.searchSongs")}
            className="pl-9"
            data-testid="song-picker-search"
          />
        </div>
        <ul
          className="grid max-h-80 gap-0.5 overflow-y-auto"
          aria-busy={pending || undefined}
          data-testid="song-picker-results"
        >
          {!pending && results.length === 0 ? (
            <li className="py-6 text-center text-sm text-text-muted">{t("studio.noResults")}</li>
          ) : null}
          {results.map((r) => (
            <li key={`${r.isPublic}-${r.id}`}>
              <button
                type="button"
                onClick={() => onPick({ id: r.id, title: r.title, titleEn: r.titleEn })}
                className="flex w-full flex-col items-start rounded-md px-3 py-2 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring"
                data-testid="song-picker-option"
              >
                <span className="flex items-center gap-2 font-medium">
                  {r.title}
                  {r.isPublic ? <Badge>{t("studio.public")}</Badge> : null}
                </span>
                {r.line ? <span className="truncate text-sm text-text-muted">{r.line}</span> : null}
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-text-muted">
          <PlusIcon aria-hidden className="mr-1 inline size-3" />
          {t("planner.newSongHint")}{" "}
          <Link href="/songs/new" className="underline">
            {t("planner.newSongLink")}
          </Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
