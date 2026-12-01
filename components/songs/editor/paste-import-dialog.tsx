"use client";

import { ClipboardPasteIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/states";
import { isPlainOrder, parsePastedLyrics, type PasteImportResult } from "@/lib/songs/paste-import";
import { sectionShortCode } from "@/lib/songs/sections";

import { useSectionName } from "../section-name";

export function PasteImportDialog({
  onImport,
  hasSections,
  triggerVariant = "secondary",
}: {
  onImport: (result: PasteImportResult) => void;
  hasSections: boolean;
  triggerVariant?: "primary" | "secondary";
}) {
  const t = useTranslations("editor");
  const tCommon = useTranslations("common");
  const sectionName = useSectionName();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const result = useMemo(() => parsePastedLyrics(text), [text]);
  const order = result.order.map((i) => sectionShortCode(result.sections[i]!)).join(" ");

  const confirm = () => {
    onImport(result);
    setOpen(false);
    setText("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={triggerVariant} data-testid="paste-lyrics">
          <ClipboardPasteIcon aria-hidden />
          {t("paste")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl" closeLabel={tCommon("close")}>
        <DialogHeader>
          <DialogTitle>{t("paste")}</DialogTitle>
          <DialogDescription>{t("pasteDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="paste-text" className="sr-only">
              {t("paste")}
            </Label>
            <Textarea
              id="paste-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("pastePlaceholder")}
              className="min-h-72 font-sans text-base leading-relaxed"
              autoFocus
              data-testid="paste-textarea"
            />
          </div>
          <div className="grid content-start gap-2" aria-live="polite">
            <h3 className="text-sm font-medium text-text-secondary">{t("pastePreview")}</h3>
            {result.sections.length === 0 ? (
              <p className="text-sm text-text-muted">{t("pasteNothing")}</p>
            ) : (
              <>
                <p className="text-sm">
                  <span data-testid="paste-found">
                    {t("pasteFound", { count: result.sections.length })}
                  </span>
                  {!isPlainOrder(result) ? (
                    <span className="block text-text-muted">{t("pasteOrder", { order })}</span>
                  ) : null}
                </p>
                <ol className="grid max-h-80 gap-2 overflow-y-auto pr-1">
                  {result.sections.map((section, i) => (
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
              </>
            )}
          </div>
        </div>
        {hasSections && result.sections.length > 0 ? (
          <Alert variant="info">{t("pasteReplaceWarning")}</Alert>
        ) : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            {tCommon("cancel")}
          </Button>
          <Button
            onClick={confirm}
            disabled={result.sections.length === 0}
            data-testid="paste-confirm"
          >
            {t("pasteUse")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
