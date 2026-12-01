import { Brand } from "@/components/layout/brand";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NotConfiguredNotice } from "@/components/layout/not-configured-notice";
import { Link } from "@/i18n/navigation";

export default function AuthLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top,var(--accent-soft),transparent_60%)]">
      <header className="flex items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" aria-label="Mezmur">
          <Brand />
        </Link>
        <LanguageSwitcher />
      </header>
      <main
        id="main"
        className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0"
      >
        <div className="grid w-full max-w-md gap-4">
          <NotConfiguredNotice />
          <div className="rounded-xl border border-border bg-surface-elevated p-6 shadow-lg sm:p-8">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
