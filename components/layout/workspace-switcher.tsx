"use client";

import { BuildingIcon, ChevronsUpDownIcon, PlusIcon, UserIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { switchWorkspaceAction } from "@/lib/workspaces/actions";

export interface WorkspaceOption {
  id: string;
  name: string;
  slug: string;
  type: "church" | "personal";
  role: "owner" | "admin" | "worship_leader" | "operator" | "musician" | "member";
}

export function WorkspaceSwitcher({
  workspaces,
  activeId,
  className,
}: {
  workspaces: WorkspaceOption[];
  activeId: string | null;
  className?: string;
}) {
  const t = useTranslations("workspace");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
  const label = (w: WorkspaceOption) => (w.type === "personal" ? t("personal") : w.name);

  const select = (id: string) => {
    if (id === active?.id) return;
    startTransition(async () => {
      const result = await switchWorkspaceAction(id);
      if (result.ok) {
        const ws = workspaces.find((w) => w.id === id);
        toast.success(t("switched", { name: ws ? label(ws) : result.name }));
        router.refresh();
      } else {
        toast.error(tCommon("errors.generic"));
      }
    });
  };

  if (!active) return null;
  const Icon = active.type === "personal" ? UserIcon : BuildingIcon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        suppressHydrationWarning
        aria-label={t("switch")}
        aria-busy={pending || undefined}
        data-testid="workspace-switcher"
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md border border-border bg-surface-sunken px-2.5 py-2 text-left text-sm hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring",
          className,
        )}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-accent-soft text-accent-text">
          <Icon aria-hidden className="size-4" />
        </span>
        <span className="grid min-w-0 flex-1">
          <span className="text-xs text-text-muted">{t("label")}</span>
          <span className="truncate font-medium">{label(active)}</span>
        </span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-text-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width) min-w-60"
      >
        <DropdownMenuLabel>{t("switch")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={active.id} onValueChange={select}>
          {workspaces.map((w) => (
            <DropdownMenuRadioItem key={w.id} value={w.id}>
              {w.type === "personal" ? <UserIcon aria-hidden /> : <BuildingIcon aria-hidden />}
              <span className="min-w-0 flex-1 truncate">{label(w)}</span>
              <Badge variant="neutral">{t(`roles.${w.role}`)}</Badge>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/church/new" data-testid="create-church">
            <PlusIcon aria-hidden />
            {t("createChurch")}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
