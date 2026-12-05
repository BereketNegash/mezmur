import type { Metadata } from "next";
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  FileUpIcon,
  LanguagesIcon,
  ListOrderedIcon,
  MonitorPlayIcon,
  PaletteIcon,
  SearchIcon,
  UsersIcon,
  WifiOffIcon,
  type LucideIcon,
} from "lucide-react";
import NextLink from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { CrossMark } from "@/components/layout/cross-mark";
import { HeroDemo } from "@/components/marketing/hero-demo";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { getCatalogSingers } from "@/lib/marketing/queries";
import { homeStructuredData, jsonLd, keywordList, localeAlternates, ogImage } from "@/lib/seo";
import { cn } from "@/lib/utils";

// Rendered once and cached; refreshed hourly so new singers appear without a release.
export const revalidate = 3600;

const OG_LOCALES: Record<AppLocale, string> = { am: "am_ET", en: "en_US" };
const FAQ = [1, 2, 3, 4, 5, 6, 7] as const;

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = (await params).locale as AppLocale;
  const t = await getTranslations({ locale, namespace: "metadata" });
  const title = t("homeTitle");
  const description = t("homeDescription");
  const image = ogImage(locale, t("ogAlt"));
  return {
    title: { absolute: title },
    description,
    keywords: keywordList(t("keywords")),
    alternates: localeAlternates(locale),
    openGraph: {
      type: "website",
      url: `/${locale}`,
      title,
      description,
      siteName: "Mezmur",
      locale: OG_LOCALES[locale],
      alternateLocale: routing.locales.filter((l) => l !== locale).map((l) => OG_LOCALES[l]),
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as AppLocale;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const meta = await getTranslations("metadata");
  const offlineT = await getTranslations("offline");
  const singers = await getCatalogSingers();

  const faq = FAQ.map((n) => ({ question: t(`faq.q${n}`), answer: t(`faq.a${n}`) }));
  const structuredData = homeStructuredData({
    locale,
    description: meta("homeDescription"),
    faq,
  });

  const features = [
    { key: "search", icon: SearchIcon },
    { key: "studio", icon: MonitorPlayIcon },
    { key: "themes", icon: PaletteIcon },
    { key: "planner", icon: ListOrderedIcon },
    { key: "offline", icon: WifiOffIcon },
    { key: "import", icon: FileUpIcon },
    { key: "team", icon: UsersIcon },
    { key: "languages", icon: LanguagesIcon },
  ] as const satisfies readonly { key: string; icon: LucideIcon }[];

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-text-primary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }}
      />
      <SiteHeader />

      <main id="main" className="flex-1">
        {/* Hero ------------------------------------------------------------------------- */}
        <section
          data-theme="dark"
          aria-labelledby="hero-title"
          className="mz-hero-glow relative isolate overflow-hidden text-text-primary"
        >
          <div aria-hidden className="mz-grid-fade absolute inset-0 -z-10" />
          <div className="mx-auto grid w-full max-w-6xl gap-14 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12 lg:pt-20 lg:pb-28">
            <div className="grid content-start gap-6">
              <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm font-medium text-gold">
                <CrossMark className="size-3.5" variant="gold" />
                {t("hero.eyebrow")}
              </p>
              <h1
                id="hero-title"
                className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.4rem]"
              >
                {t("hero.titleLead")}{" "}
                <span className="mz-text-gradient">{t("hero.titleHighlight")}</span>
              </h1>
              <p className="max-w-xl text-lg text-text-secondary">{t("hero.body")}</p>

              <form
                action={`/${locale}/library`}
                method="get"
                role="search"
                className="flex max-w-xl items-center gap-1 rounded-xl border border-white/10 bg-white/6 p-1.5 shadow-lg shadow-black/20 backdrop-blur transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40"
              >
                <label htmlFor="home-search" className="sr-only">
                  {t("hero.searchLabel")}
                </label>
                <SearchIcon aria-hidden className="ms-2.5 size-5 shrink-0 text-text-muted" />
                <input
                  id="home-search"
                  name="q"
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  placeholder={t("hero.searchPlaceholder")}
                  suppressHydrationWarning
                  data-testid="home-search"
                  className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base text-text-primary outline-none placeholder:text-text-muted"
                />
                <button
                  type="submit"
                  suppressHydrationWarning
                  className={cn(buttonVariants({ size: "md" }), "shrink-0")}
                >
                  {t("hero.searchButton")}
                </button>
              </form>

              <div className="flex flex-wrap gap-3">
                <NextLink
                  href="/studio/quick"
                  className={cn(buttonVariants({ size: "lg" }), "shadow-lg shadow-accent/25")}
                  data-testid="home-present"
                >
                  <MonitorPlayIcon aria-hidden />
                  {t("hero.ctaPresent")}
                </NextLink>
                <Link
                  href="/library"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                    "border-white/15 bg-white/5 hover:bg-white/10",
                  )}
                  data-testid="home-browse"
                >
                  {t("hero.ctaBrowse")}
                  <ArrowRightIcon aria-hidden className="rtl:rotate-180" />
                </Link>
              </div>

              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-secondary">
                {(["trustAccount", "trustOffline", "trustLanguages"] as const).map((key) => (
                  <li key={key} className="inline-flex items-center gap-2">
                    <CheckIcon aria-hidden className="size-4 text-success" />
                    {t(`hero.${key}`)}
                  </li>
                ))}
              </ul>
            </div>

            <HeroDemo />
          </div>
        </section>

        {/* Features --------------------------------------------------------------------- */}
        <section
          id="features"
          data-theme="light"
          aria-labelledby="features-title"
          className="scroll-mt-16 bg-surface py-20 text-text-primary sm:py-28"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              id="features-title"
              eyebrow={t("features.eyebrow")}
              title={t("features.title")}
              body={t("features.body")}
            />
            <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ key, icon: Icon }) => (
                <li
                  key={key}
                  className="mz-reveal group rounded-2xl border border-border bg-surface-elevated p-6 shadow-sm transition duration-(--duration-slow) hover:-translate-y-1 hover:border-accent/30 hover:shadow-lg"
                >
                  <span className="mb-5 flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent-text ring-1 ring-accent/15 transition group-hover:bg-accent group-hover:text-accent-foreground">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <h3 className="text-base font-semibold">{t(`features.${key}Title`)}</h3>
                  <p className="mt-2 text-sm text-text-secondary">{t(`features.${key}Body`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Amharic search ----------------------------------------------------------------- */}
        <section
          data-theme="light"
          aria-labelledby="search-title"
          className="border-y border-border bg-surface-sunken py-20 text-text-primary sm:py-28"
        >
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
            <div className="mz-reveal">
              <SectionHeading
                id="search-title"
                eyebrow={t("search.eyebrow")}
                title={t("search.title")}
                body={t("search.body")}
                align="start"
              />
            </div>
            <div
              aria-hidden
              className="mz-reveal rounded-3xl border border-border bg-surface-elevated p-6 shadow-lg sm:p-8"
            >
              <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
                <SearchIcon className="size-5 text-text-muted" />
                <span lang="am" className="text-lg">
                  ሐሌሉያ
                </span>
                <span className="h-6 w-0.5 animate-pulse bg-accent motion-reduce:animate-none" />
              </div>
              <div className="mt-5 grid gap-2">
                {["ሐሌሉያ", "ሃሌሉያ", "ሀሌሉያ"].map((spelling) => (
                  <div
                    key={spelling}
                    className="flex items-center justify-between rounded-lg bg-surface-sunken px-4 py-2.5"
                  >
                    <span lang="am" className="text-base">
                      {spelling}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success">
                      <CheckIcon className="size-3.5" />
                      {t("search.found")}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-xs font-semibold tracking-wider text-text-muted uppercase">
                {t("search.families")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2" lang="am">
                {[
                  ["ሀ", "ሐ", "ኀ"],
                  ["ሰ", "ሠ"],
                  ["አ", "ዐ"],
                  ["ጸ", "ፀ"],
                ].map((family) => (
                  <span
                    key={family.join("")}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-lg"
                  >
                    {family.join(" = ")}
                  </span>
                ))}
              </div>
              <p className="mt-6 text-xs font-semibold tracking-wider text-text-muted uppercase">
                {t("search.latin")}
              </p>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-base">
                <span
                  lang="en"
                  className="rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-sm"
                >
                  yesus
                </span>
                <ArrowRightIcon className="size-4 text-text-muted rtl:rotate-180" />
                <span lang="am" className="rounded-lg bg-accent-soft px-3 py-1.5 text-accent-text">
                  ኢየሱስ
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* How it works ------------------------------------------------------------------- */}
        <section
          data-theme="light"
          aria-labelledby="steps-title"
          className="bg-surface py-20 text-text-primary sm:py-28"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              id="steps-title"
              eyebrow={t("steps.eyebrow")}
              title={t("steps.title")}
            />
            <ol className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
              <span
                aria-hidden
                className="absolute top-8 right-[16%] left-[16%] hidden border-t-2 border-dashed border-border-strong md:block"
              />
              {([1, 2, 3] as const).map((n) => (
                <li
                  key={n}
                  className="mz-reveal relative grid justify-items-center gap-3 text-center"
                >
                  <span className="mz-gold-ring relative flex size-16 items-center justify-center rounded-full text-2xl font-bold text-gold shadow-md">
                    {t(`steps.n${n}`)}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold">{t(`steps.t${n}`)}</h3>
                  <p className="max-w-xs text-sm text-text-secondary">{t(`steps.b${n}`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Offline ------------------------------------------------------------------------ */}
        <section
          data-theme="dark"
          aria-labelledby="offline-title"
          className="relative isolate overflow-hidden bg-surface py-20 text-text-primary sm:py-28"
        >
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-[radial-gradient(50%_60%_at_85%_40%,rgb(91_91_214/0.28),transparent_70%),radial-gradient(40%_50%_at_10%_90%,rgb(216_180_90/0.1),transparent_70%)]"
          />
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr]">
            <div className="mz-reveal grid gap-6">
              <SectionHeading
                id="offline-title"
                eyebrow={t("offline.eyebrow")}
                title={t("offline.title")}
                body={t("offline.body")}
                align="start"
              />
              <ul className="grid gap-3">
                {(["point1", "point2", "point3"] as const).map((key) => (
                  <li key={key} className="flex items-start gap-3 text-text-secondary">
                    <CheckCircle2Icon aria-hidden className="mt-1 size-5 shrink-0 text-success" />
                    {t(`offline.${key}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div
              aria-hidden
              className="mz-reveal mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-surface-elevated/80 p-6 shadow-2xl shadow-black/40 backdrop-blur"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                  <WifiOffIcon className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{t("offline.card")}</p>
                  <p className="text-sm text-success">{offlineT("ready")}</p>
                </div>
              </div>
              <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/8">
                <div className="h-full w-full rounded-full bg-gradient-to-r from-accent to-success" />
              </div>
              <ul className="mt-5 grid gap-2.5 text-sm">
                {(["songs", "backgrounds", "logo"] as const).map((key) => (
                  <li
                    key={key}
                    className="flex items-center justify-between rounded-lg bg-white/4 px-3 py-2.5"
                  >
                    <span className="text-text-secondary">{t(`offline.${key}`)}</span>
                    <CheckCircle2Icon className="size-4 text-success" />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Singers (from the catalogue in the database) --------------------------------- */}
        {singers.length > 0 ? (
          <section
            data-theme="light"
            aria-labelledby="singers-title"
            className="bg-surface py-20 text-text-primary sm:py-28"
            data-testid="home-singers"
          >
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
              <SectionHeading
                id="singers-title"
                eyebrow={t("singers.eyebrow")}
                title={t("singers.title")}
                body={t("singers.body")}
              />
              <ul className="mz-reveal mx-auto mt-12 flex max-w-4xl flex-wrap justify-center gap-2.5">
                {singers.map((singer) => (
                  <li key={singer.id}>
                    <Link
                      href={{ pathname: "/library", query: { artist: singer.id } }}
                      className="inline-flex items-baseline gap-2 rounded-full border border-border bg-surface-elevated px-3.5 py-1.5 text-sm shadow-sm transition hover:border-accent/40 hover:text-accent-text hover:shadow-md sm:px-4 sm:py-2 sm:text-base"
                    >
                      <span lang="am" className="font-medium">
                        {singer.nameAm}
                      </span>
                      {singer.nameEn ? (
                        <span lang="en" className="hidden text-xs text-text-muted sm:inline">
                          {singer.nameEn}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-10 flex justify-center">
                <Link href="/library" className={buttonVariants({ variant: "secondary" })}>
                  {t("singers.all")}
                  <ArrowRightIcon aria-hidden className="rtl:rotate-180" />
                </Link>
              </div>
            </div>
          </section>
        ) : null}

        {/* FAQ ---------------------------------------------------------------------------- */}
        <section
          id="faq"
          data-theme="light"
          aria-labelledby="faq-title"
          className="scroll-mt-16 border-t border-border bg-surface-sunken py-20 text-text-primary sm:py-28"
        >
          <div className="mx-auto grid w-full max-w-6xl items-start gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="lg:sticky lg:top-28">
              <SectionHeading
                id="faq-title"
                eyebrow={t("faq.eyebrow")}
                title={t("faq.title")}
                align="start"
              />
            </div>
            <div className="grid gap-3">
              {faq.map(({ question, answer }, i) => (
                <details
                  key={question}
                  className="group rounded-xl border border-border bg-surface-elevated shadow-sm open:shadow-md"
                  open={i === 0}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
                    {question}
                    <ChevronDownIcon
                      aria-hidden
                      className="size-5 shrink-0 text-text-muted transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <p className="px-5 pb-5 text-text-secondary">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final call to action ------------------------------------------------------------ */}
        <section
          data-theme="dark"
          aria-labelledby="cta-title"
          className="bg-surface px-4 py-20 sm:px-6 sm:py-24"
        >
          <div className="mz-hero-glow relative isolate mx-auto max-w-5xl overflow-hidden rounded-3xl border border-white/10 px-6 py-14 text-center shadow-2xl sm:px-12 sm:py-20">
            <CrossMark
              variant="gold"
              className="mx-auto mb-5 size-9 drop-shadow-[0_0_18px_rgb(233_196_106/0.45)]"
            />
            <h2
              id="cta-title"
              className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
            >
              {t("cta.title")}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-text-secondary">{t("cta.body")}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <NextLink
                href="/studio/quick"
                className={cn(buttonVariants({ size: "lg" }), "shadow-lg shadow-accent/25")}
              >
                <MonitorPlayIcon aria-hidden />
                {t("hero.ctaPresent")}
              </NextLink>
              <Link
                href="/register"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "border-white/15 bg-white/5 hover:bg-white/10",
                )}
              >
                {t("cta.register")}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function SectionHeading({
  id,
  eyebrow,
  title,
  body,
  align = "center",
}: {
  id: string;
  eyebrow: string;
  title: string;
  body?: string;
  align?: "center" | "start";
}) {
  return (
    <div
      className={cn(
        "grid gap-4",
        align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl",
      )}
    >
      <p className="text-sm font-semibold tracking-wide text-accent-text">{eyebrow}</p>
      <h2 id={id} className="text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {body ? <p className="text-lg text-text-secondary">{body}</p> : null}
    </div>
  );
}
