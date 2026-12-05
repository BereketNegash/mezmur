"use client";

import { CopyIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { Link, useRouter } from "@/i18n/navigation";
import { copyVerseListAction } from "@/lib/verses/actions";
import type { VerseListSummary } from "@/lib/verses/queries";

/** The workspace's verse lists; editors can copy one to reuse it for another sermon. */
export function VerseLists({ lists, canEdit }: { lists: VerseListSummary[]; canEdit: boolean }) {
  const t = useTranslations("verses");
  const format = useFormatter();

  return (
    <ul
      className="divide-y divide-border rounded-lg border border-border bg-surface"
      data-testid="verse-lists"
    >
      {lists.map((l) => (
        <li
          key={l.id}
          className="flex flex-wrap items-center gap-3 px-4 py-3"
          data-testid="verse-list-row"
        >
          <Link href={`/verses/${l.id}`} className="min-w-0 flex-1 hover:underline">
            <span className="block truncate font-medium">{l.title}</span>
            <span className="text-sm text-text-muted">
              {t("verseCount", { count: l.verseCount })} ·{" "}
              {t("updated", {
                date: format.dateTime(new Date(l.updatedAt), {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }),
              })}
            </span>
          </Link>
          {canEdit ? <CopyButton list={l} /> : null}
        </li>
      ))}
    </ul>
  );
}

function CopyButton({ list }: { list: VerseListSummary }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const copy = () =>
    startTransition(async () => {
      const result = await copyVerseListAction(list.id, t("verses.copyOf", { title: list.title }));
      if (!result.ok) return void toast.error(t("common.errors.generic"));
      toast.success(t("verses.copied"));
      router.push(`/verses/${result.id}`);
    });
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={copy}
      loading={pending}
      data-testid="verse-list-copy"
    >
      <CopyIcon aria-hidden />
      {t("verses.copy")}
    </Button>
  );
}
