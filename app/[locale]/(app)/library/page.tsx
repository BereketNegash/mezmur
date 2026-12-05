import type { Metadata } from "next";
import { LibraryIcon, PlusIcon, SearchXIcon, UploadIcon } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { LibraryControls } from "@/components/songs/library-controls";
import { SongList } from "@/components/songs/song-list";
import { buttonVariants } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Link } from "@/i18n/navigation";
import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import {
  canEditIn,
  getCatalogOptions,
  libraryParamsSchema,
  PAGE_SIZE,
  scopeOrganization,
  searchLibrary,
  type LibraryParams,
  type LibraryScope,
} from "@/lib/songs/queries";
import { localeAlternates } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { getMyWorkspaces, resolveActiveWorkspace, type Workspace } from "@/lib/workspaces/queries";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/[locale]/library">): Promise<Metadata> {
  const locale = (await params).locale as AppLocale;
  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: "library" });
  // Search and filter results are endless variations of this page: keep them out of the
  // index (still followed, so the songs they link to are found).
  const filtered = Object.values(query).some((v) => v !== undefined && v !== "");
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: localeAlternates(locale, "/library"),
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

function hrefWith(
  base: Record<string, string | undefined>,
  changes: Record<string, string | undefined>,
) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...changes })) if (v) params.set(k, v);
  const qs = params.toString();
  return qs ? `/library?${qs}` : "/library";
}

export default async function LibraryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/library">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const t = await getTranslations("library");
  const user = await getCurrentUser();
  const parsed = libraryParamsSchema.parse(await searchParams);
  // Guests see the public library only (no favourites, no workspaces).
  const query: LibraryParams = user ? parsed : { ...parsed, scope: "public", fav: false };

  const workspaces = user ? await getMyWorkspaces(user.id) : [];
  const active = user ? await resolveActiveWorkspace(workspaces) : null;
  const { scope, organization } = user
    ? scopeOrganization(query.scope, workspaces, active)
    : { scope: "public" as const, organization: null };
  const hasChurch = workspaces.some((w) => w.type === "church");
  const canEdit = scope !== "public" && canEditIn(organization);
  const catalog = await getCatalogOptions(organization?.id ?? null);

  const tabs: { scope: LibraryScope; label: string }[] = user
    ? [
        { scope: "mine", label: t("scopes.mine") },
        ...(hasChurch ? [{ scope: "church" as const, label: t("scopes.church") }] : []),
        { scope: "public", label: t("scopes.public") },
      ]
    : [];
  const tGuest = await getTranslations("guest");

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">{t("title")}</h1>
        {canEdit && organization ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/songs/import?workspace=${organization.id}`}
              className={buttonVariants({ variant: "secondary" })}
              data-testid="import-songs"
            >
              <UploadIcon aria-hidden />
              {t("importSongs")}
            </Link>
            <Link
              href={`/songs/new?workspace=${organization.id}`}
              className={buttonVariants()}
              data-testid="new-song"
            >
              <PlusIcon aria-hidden />
              {t("newSong")}
            </Link>
          </div>
        ) : null}
      </div>

      {!user ? (
        <div
          className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft px-4 py-3"
          data-testid="guest-banner"
        >
          <p className="min-w-0 flex-1 text-sm">
            <span className="block font-medium text-text-primary">{tGuest("banner")}</span>
            <span className="text-text-secondary">{tGuest("bannerCta")}</span>
          </p>
          <Link href="/register" className={buttonVariants({ size: "sm" })}>
            {tGuest("register")}
          </Link>
        </div>
      ) : null}

      {tabs.length ? (
        <nav aria-label={t("scopes.label")} className="-mx-1 overflow-x-auto px-1">
          <ul className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-sunken p-1">
            {tabs.map((tab) => (
              <li key={tab.scope}>
                <Link
                  href={hrefWith({}, { scope: tab.scope === "mine" ? undefined : tab.scope })}
                  aria-current={tab.scope === scope ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium whitespace-nowrap text-text-secondary transition-colors hover:text-text-primary",
                    tab.scope === scope && "bg-surface-elevated text-text-primary shadow-sm",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <LibraryControls
        categories={catalog.categories}
        artists={catalog.artists}
        albums={catalog.albums}
        showFavorites={Boolean(user)}
      />

      <Suspense key={JSON.stringify(query)} fallback={<ResultsSkeleton />}>
        <Results
          locale={locale}
          query={query}
          scope={scope}
          organization={organization}
          canEdit={canEdit}
        />
      </Suspense>
    </div>
  );
}

async function Results({
  locale,
  query,
  scope,
  organization,
  canEdit,
}: {
  locale: string;
  query: LibraryParams;
  scope: LibraryScope;
  organization: Workspace | null;
  canEdit: boolean;
}) {
  const t = await getTranslations();
  const base = {
    q: query.q || undefined,
    scope: scope === "mine" ? undefined : scope,
    category: query.category,
    artist: query.artist,
    album: query.album,
    lang: query.lang,
    fav: query.fav ? "1" : undefined,
    sort: query.sort === "relevance" ? undefined : query.sort,
  };

  let result: Awaited<ReturnType<typeof searchLibrary>>;
  try {
    result = await searchLibrary(query, organization?.id ?? null);
  } catch (error) {
    console.error("library search failed", error);
    return (
      <ErrorState
        title={t("library.errorTitle")}
        description={t("errorsPage.errorBody")}
        action={
          <Link
            href={hrefWith(base, { page: query.page > 1 ? String(query.page) : undefined })}
            className={buttonVariants({ variant: "secondary" })}
          >
            {t("common.retry")}
          </Link>
        }
      />
    );
  }

  const filtered = Boolean(
    query.q || query.category || query.artist || query.album || query.lang || query.fav,
  );
  if (result.songs.length === 0) {
    if (filtered) {
      return (
        <EmptyState
          icon={SearchXIcon}
          title={
            query.q ? t("library.noResultsTitle", { query: query.q }) : t("library.filters.clear")
          }
          description={t("library.noResultsBody")}
          action={
            <Link
              href={hrefWith({ scope: base.scope }, {})}
              className={buttonVariants({ variant: "secondary" })}
            >
              {t("library.filters.clear")}
            </Link>
          }
        />
      );
    }
    if (scope === "public") {
      return (
        <EmptyState
          icon={LibraryIcon}
          title={t("library.emptyPublicTitle")}
          description={t("library.emptyPublicBody")}
        />
      );
    }
    return (
      <EmptyState
        icon={LibraryIcon}
        title={t("library.emptyWorkspaceTitle")}
        description={
          canEdit ? t("library.emptyWorkspaceBody") : t("library.emptyWorkspaceReadOnly")
        }
        action={
          canEdit && organization ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Link href={`/songs/new?workspace=${organization.id}`} className={buttonVariants()}>
                <PlusIcon aria-hidden />
                {t("library.newSong")}
              </Link>
              <Link
                href={`/songs/import?workspace=${organization.id}`}
                className={buttonVariants({ variant: "secondary" })}
              >
                <UploadIcon aria-hidden />
                {t("library.importSongs")}
              </Link>
            </div>
          ) : undefined
        }
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  return (
    <section className="grid gap-3" aria-live="polite">
      <p className="text-sm text-text-muted" data-testid="result-count">
        {t("library.results", { count: result.total })}
      </p>
      <SongList songs={result.songs} />
      <Pagination
        page={query.page}
        totalPages={totalPages}
        hrefFor={(page) =>
          `/${locale}${hrefWith(base, { page: page > 1 ? String(page) : undefined })}`
        }
        labels={{
          nav: t("common.pagination.label"),
          previous: t("common.pagination.previous"),
          next: t("common.pagination.next"),
          pageOf: t("common.pagination.pageOf", { page: query.page, total: totalPages }),
        }}
      />
    </section>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true">
      <Skeleton className="h-4 w-24" />
      <div className="divide-y divide-border rounded-lg border border-border">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="grid gap-2 px-4 py-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
