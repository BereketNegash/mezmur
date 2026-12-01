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
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { PlusIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cleanSequence, defaultSequence, isDefaultOrder, moveItem } from "@/lib/songs/arrangement";
import { sectionShortCode } from "@/lib/songs/sections";
import { cn } from "@/lib/utils";

import { useSectionName } from "../section-name";
import type { EditorSection } from "./sections-editor";

function Chip({
  dndId,
  code,
  title,
  onRemove,
}: {
  dndId: string;
  code: string;
  title: string;
  onRemove: () => void;
}) {
  const t = useTranslations("editor");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: dndId,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "inline-flex items-center rounded-md border border-accent/40 bg-accent-soft text-sm",
        isDragging && "z-(--z-sticky) shadow-md",
      )}
      data-testid="order-chip"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        title={title}
        aria-label={t("orderDrag", { code })}
        className="cursor-grab touch-none px-2.5 py-1 font-medium focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
      >
        {code}
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t("orderRemove", { code })}
        className="border-l border-accent/30 px-1.5 py-1 text-text-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-ring"
      >
        <XIcon aria-hidden className="size-3.5" />
      </button>
    </li>
  );
}

/** Singing order editor: chips (drag to reorder, × to remove) plus "add" buttons per section. */
export function ArrangementEditor({
  sections,
  sequence,
  onChange,
}: {
  sections: EditorSection[];
  sequence: string[];
  onChange: (sequence: string[]) => void;
}) {
  const t = useTranslations("editor");
  const sectionName = useSectionName();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const byId = new Map(sections.map((s) => [s.id, s]));
  const custom = !isDefaultOrder(sequence, sections);
  const shown = custom ? cleanSequence(sequence, sections) : defaultSequence(sections);
  const dndIds = shown.map((id, i) => `${i}:${id}`);

  const set = (next: string[]) => onChange(isDefaultOrder(next, sections) ? [] : next);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    set(moveItem(shown, dndIds.indexOf(String(active.id)), dndIds.indexOf(String(over.id))));
  };

  if (sections.length === 0) return null;

  return (
    <div className="grid gap-3">
      <p className="text-sm text-text-secondary">
        {custom ? t("orderDescription") : t("orderDefault")}
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={dndIds} strategy={horizontalListSortingStrategy}>
          <ol className="flex flex-wrap gap-1.5" aria-label={t("order")} data-testid="order-chips">
            {shown.map((id, i) => {
              const section = byId.get(id)!;
              return (
                <Chip
                  key={dndIds[i]}
                  dndId={dndIds[i]!}
                  code={sectionShortCode(section)}
                  title={sectionName(section)}
                  onRemove={() => set(shown.filter((_, j) => j !== i))}
                />
              );
            })}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-text-muted">{t("orderAdd")}</span>
        {sections.map((section) => (
          <Button
            key={section.id}
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2"
            onClick={() => set([...shown, section.id])}
            title={sectionName(section)}
          >
            <PlusIcon aria-hidden className="size-3!" />
            {sectionShortCode(section)}
          </Button>
        ))}
        {custom ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7"
            onClick={() => onChange([])}
          >
            <RotateCcwIcon aria-hidden />
            {t("orderReset")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
