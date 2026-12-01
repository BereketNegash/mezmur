"use client";

import { LogOutIcon, MenuIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { IconButton } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { HiddenField } from "@/components/ui/input";
import { Link, usePathname } from "@/i18n/navigation";
import { signOutAction } from "@/lib/auth/actions";
import { cn } from "@/lib/utils";

import { Brand } from "./brand";
import { LanguageSwitcher } from "./language-switcher";
import { navItems } from "./nav-items";
import { WorkspaceSwitcher, type WorkspaceOption } from "./workspace-switcher";

const SIGN_OUT_FORM_ID = "sign-out-form";

function NavLinks({
  churchSlug,
  onNavigate,
}: {
  churchSlug: string | null;
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <ul className="grid gap-1">
      {navItems(churchSlug).map(({ href, labelKey, icon: Icon, also = [], unlocalized }) => {
        const active = [href, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`));
        const className = cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary",
          active && "bg-accent-soft text-text-primary",
        );
        const content = (
          <>
            <Icon
              aria-hidden
              className={cn("size-4", active ? "text-accent-text" : "text-text-muted")}
            />
            {t(labelKey)}
          </>
        );
        return (
          <li key={href}>
            {unlocalized ? (
              <a href={href} className={className} data-testid={`nav-${labelKey}`}>
                {content}
              </a>
            ) : (
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={className}
                data-testid={`nav-${labelKey}`}
              >
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return (
    parts
      .map((p) => Array.from(p)[0] ?? "")
      .join("")
      .toUpperCase() || "?"
  );
}

export function AppShell({
  user,
  workspaces,
  activeWorkspaceId,
  children,
}: {
  user: { displayName: string; email: string };
  workspaces: WorkspaceOption[];
  activeWorkspaceId: string | null;
  children: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [mobileOpen, setMobileOpen] = useState(false);
  const active = workspaces.find((w) => w.id === activeWorkspaceId);
  const churchSlug = active?.type === "church" ? active.slug : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <form id={SIGN_OUT_FORM_ID} action={signOutAction} className="hidden">
        <HiddenField name="locale" value={locale} />
      </form>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-border bg-surface-sunken px-3 py-4 lg:flex">
        <Link href="/dashboard" className="px-2" aria-label={t("nav.dashboard")}>
          <Brand />
        </Link>
        <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
        <nav aria-label={t("nav.mainNavigation")}>
          <NavLinks churchSlug={churchSlug} />
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-(--z-sticky) flex h-14 items-center gap-2 border-b border-border bg-surface/90 px-3 backdrop-blur sm:px-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <IconButton label={t("nav.openMenu")} className="lg:hidden">
                <MenuIcon />
              </IconButton>
            </SheetTrigger>
            <SheetContent side="left" closeLabel={t("common.close")} className="px-3 py-4">
              <SheetTitle className="px-2">
                <Brand />
              </SheetTitle>
              <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
              <nav aria-label={t("nav.mainNavigation")}>
                <NavLinks churchSlug={churchSlug} onNavigate={() => setMobileOpen(false)} />
              </nav>
            </SheetContent>
          </Sheet>
          <Link href="/dashboard" className="lg:hidden" aria-label={t("nav.dashboard")}>
            <Brand className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
          </Link>

          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher />
            <DropdownMenu>
              <DropdownMenuTrigger
                suppressHydrationWarning
                aria-label={t("nav.userMenu")}
                data-testid="user-menu"
                className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text hover:bg-accent/30 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {initials(user.displayName)}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-60">
                <DropdownMenuLabel className="grid gap-0.5 py-2">
                  <span className="truncate text-sm font-medium text-text-primary">
                    {user.displayName}
                  </span>
                  <span className="truncate font-normal">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <button type="submit" form={SIGN_OUT_FORM_ID} className="w-full">
                    <LogOutIcon aria-hidden />
                    {t("common.signOut")}
                  </button>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
