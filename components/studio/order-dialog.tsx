"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { ArrangementEditor } from "@/components/songs/editor/arrangement-editor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { saveChurchOrderAction, type PresentationSong } from "@/lib/studio/actions";

/**
 * Edits a song's singing order from the studio. Saved as the church's own order (Spec §9.5),
 * never as a change to the song.
 */
export function OrderDialog({
  open,
  onOpenChange,
  song,
  organizationId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  song: PresentationSong;
  organizationId: string;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const [sequence, setSequence] = useState<string[]>(song.arrangement);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Start from the song's current order each time the dialog opens.
  if (open && openedFor !== song.id) {
    setOpenedFor(song.id);
    setSequence(song.arrangement);
  }
  if (!open && openedFor !== null) setOpenedFor(null);

  const save = () =>
    startTransition(async () => {
      const result = await saveChurchOrderAction(song.id, organizationId, sequence);
      if (!result.ok) return void toast.error(t("common.errors.generic"));
      toast.success(t("studio.order.saved"));
      onSaved();
      onOpenChange(false);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t("common.close")}
        className="max-w-2xl"
        data-testid="order-dialog"
      >
        <DialogHeader>
          <DialogTitle>{t("studio.order.title", { title: song.title })}</DialogTitle>
          <DialogDescription>{t("studio.order.description")}</DialogDescription>
        </DialogHeader>
        <ArrangementEditor
          sections={song.sections.map((s) => ({
            id: s.id,
            type: s.type,
            number: s.number,
            label: s.label ?? null,
            lyrics: s.lyrics,
          }))}
          sequence={sequence}
          onChange={setSequence}
        />
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button onClick={save} loading={pending} data-testid="order-save">
            {t("studio.appearance.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
