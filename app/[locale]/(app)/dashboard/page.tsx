import type { Metadata } from "next";
import { ClockIcon, HeartIcon, LibraryIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getMyProfile } from "@/lib/profile/queries";
import { canEditIn, getFavoriteSongs, getRecentSongs, type SongLink } from "@/lib/songs/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as AppLocale, namespace: "dashboard" });
  return { title: t("title") };
}

const NOTICES = {
  confirmed: "auth.notices.confirmed",
  passwordUpdated: "auth.notices.passwordUpdated",
  joined: "invite.joined",
} as const;

function SongLinks({ songs }: { songs: SongLink[] }) {
  return (
    <ul className="grid gap-1">
      {songs.map((song) => (
        <li key={song.id}>
          <Link
            href={`/songs/${song.id}`}
            className="flex flex-col rounded-md px-2 py-1.5 transition-colors hover:bg-surface-hover"
          >
            <span lang="am" className="truncate font-medium">
              {song.titleAm}
            </span>
            {song.titleEn ? (
              <span className="truncate text-xs text-text-muted">{song.titleEn}</span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function DashboardPage({
  params,
  searchParams,
}: PageProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const query = await searchParams;
  const t = await getTranslations();
  const user = await requireUser(locale as AppLocale);
  const [profile, workspaces, recent, favorites] = await Promise.all([
    getMyProfile(user.id),
    getMyWorkspaces(user.id),
    getRecentSongs(),
    getFavoriteSongs(),
  ]);
  const active = await resolveActiveWorkspace(workspaces);
  const workspaceName =
    active?.type === "personal" ? t("workspace.personal") : (active?.name ?? "");
  const notice =
    typeof query.notice === "string" ? NOTICES[query.notice as keyof typeof NOTICES] : undefined;
  const newSongHref =
    active && canEditIn(active) ? `/songs/new?workspace=${active.id}` : "/songs/new";

  return (
    <div className="grid gap-6">
      {notice ? <Alert variant="success">{t(notice)}</Alert> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold sm:text-3xl" data-testid="dashboard-heading">
            {t("dashboard.greeting", { name: profile?.displayName || user.email })}
          </h1>
          <p className="text-text-secondary">
            {t("dashboard.currentWorkspace", { workspace: workspaceName })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/library" className={buttonVariants({ variant: "secondary" })}>
            <LibraryIcon aria-hidden />
            {t("dashboard.openLibrary")}
          </Link>
          <Link href={newSongHref} className={buttonVariants()}>
            <PlusIcon aria-hidden />
            {t("dashboard.newSong")}
          </Link>
        </div>
      </div>

      {recent.length === 0 && favorites.length === 0 ? (
        <EmptyState
          icon={SparklesIcon}
          title={t("dashboard.emptyTitle")}
          description={t("dashboard.emptyBody")}
          action={
            <Link href="/settings" className={buttonVariants({ variant: "secondary" })}>
              {t("dashboard.emptyAction")}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {recent.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClockIcon aria-hidden className="size-4 text-text-muted" />
                  {t("dashboard.recentTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <SongLinks songs={recent} />
              </CardContent>
            </Card>
          ) : null}
          {favorites.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <HeartIcon aria-hidden className="size-4 text-accent-text" />
                  {t("dashboard.favoritesTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <SongLinks songs={favorites} />
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
