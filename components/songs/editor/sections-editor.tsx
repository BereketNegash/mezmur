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
  ArrowUpIcon,
  CopyIcon,
  GripVerticalIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, IconButton } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { moveItem } from "@/lib/songs/arrangement";
import { SECTION_TYPES, type SectionType } from "@/lib/songs/sections";
import { cn } from "@/lib/utils";

import { useSectionName } from "../section-name";

export interface EditorSection {
  id: string;
  type: SectionType;
  label: string | null;
  number: number | null;
  lyrics: string;
}

function SortableSection({
  section,
  index,
  count,
  onChange,
  onDuplicate,
  onMove,
  onDelete,
}: {
  section: EditorSection;
  index: number;
  count: number;
  onChange: (patch: Partial<EditorSection>) => void;
  onDuplicate: () => void;
  onMove: (to: number) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("editor");
  const tTypes = useTranslations("sectionTypes");
  const sectionName = useSectionName();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.id });
  const base = `section-${section.id}`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid gap-3 rounded-lg border border-border bg-surface-sunken p-3 sm:p-4",
        isDragging && "relative z-(--z-sticky) border-accent shadow-lg",
      )}
      data-testid="editor-section"
    >
      <div className="flex flex-wrap items-end gap-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`${t("dragSection")}: ${sectionName(section)}`}
          className="mb-1 flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
        >
          <GripVerticalIcon aria-hidden className="size-4" />
        </button>
        <div className="grid gap-1">
          <Label htmlFor={`${base}-type`} className="text-xs text-text-muted">
            {t("sectionType")}
          </Label>
          <Select
            value={section.type}
            onValueChange={(type) =>
              onChange({
                type: type as SectionType,
                number: type === "verse" ? (section.number ?? 1) : null,
              })
            }
          >
            <SelectTrigger id={`${base}-type`} className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SECTION_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {tTypes(type)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {section.type === "verse" ? (
          <div className="grid gap-1">
            <Label htmlFor={`${base}-number`} className="text-xs text-text-muted">
              {t("sectionNumber")}
            </Label>
            <Input
              id={`${base}-number`}
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              value={section.number ?? ""}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                onChange({ number: Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : null });
              }}
              className="h-9 w-20"
            />
          </div>
        ) : null}
        {section.type === "custom" ? (
          <div className="grid gap-1">
            <Label htmlFor={`${base}-label`} className="text-xs text-text-muted">
              {t("sectionLabel")}
            </Label>
            <Input
              id={`${base}-label`}
              value={section.label ?? ""}
              maxLength={40}
              onChange={(e) => onChange({ label: e.target.value })}
              className="h-9 w-40"
            />
          </div>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              label={`${t("sectionActions")}: ${sectionName(section)}`}
              size="icon-sm"
              className="mb-0.5 ml-auto"
            >
              <MoreHorizontalIcon />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onDuplicate}>
              <CopyIcon aria-hidden />
              {t("duplicateSection")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onMove(index - 1)} disabled={index === 0}>
              <ArrowUpIcon aria-hidden />
              {t("moveUp")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onMove(index + 1)} disabled={index === count - 1}>
              <ArrowDownIcon aria-hidden />
              {t("moveDown")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="danger" onSelect={onDelete}>
              <Trash2Icon aria-hidden />
              {t("deleteSection")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${base}-lyrics`} className="sr-only">
          {`${t("sectionLyrics")}: ${sectionName(section)}`}
        </Label>
        <Textarea
          id={`${base}-lyrics`}
          value={section.lyrics}
          onChange={(e) => onChange({ lyrics: e.target.value })}
          rows={4}
          className="[field-sizing:content] min-h-28 text-base leading-[1.8]"
          aria-describedby={`${base}-hint`}
        />
        <p id={`${base}-hint`} className="text-xs text-text-muted">
          {t("sectionLyricsHint")}
        </p>
      </div>
    </li>
  );
}

export function SectionsEditor({
  sections,
  onChange,
}: {
  sections: EditorSection[];
  onChange: (sections: EditorSection[]) => void;
}) {
  const t = useTranslations("editor");
  const tTypes = useTranslations("sectionTypes");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = sections.findIndex((s) => s.id === active.id);
    const to = sections.findIndex((s) => s.id === over.id);
    onChange(moveItem(sections, from, to));
  };

  const update = (id: string, patch: Partial<EditorSection>) =>
    onChange(sections.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const add = (type: SectionType) => {
    const verses = sections.filter((s) => s.type === "verse").length;
    onChange([
      ...sections,
      {
        id: crypto.randomUUID(),
        type,
        label: null,
        number: type === "verse" ? verses + 1 : null,
        lyrics: "",
      },
    ]);
  };

  return (
    <div className="grid gap-3">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ol className="grid gap-3">
            {sections.map((section, index) => (
              <SortableSection
                key={section.id}
                section={section}
                index={index}
                count={sections.length}
                onChange={(patch) => update(section.id, patch)}
                onDuplicate={() =>
                  onChange([
                    ...sections.slice(0, index + 1),
                    { ...section, id: crypto.randomUUID() },
                    ...sections.slice(index + 1),
                  ])
                }
                onMove={(to) => onChange(moveItem(sections, index, to))}
                onDelete={() => onChange(sections.filter((s) => s.id !== section.id))}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-fit" data-testid="add-section">
            <PlusIcon aria-hidden />
            {t("addSection")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {SECTION_TYPES.map((type) => (
            <DropdownMenuItem key={type} onSelect={() => add(type)}>
              {tTypes(type)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
