import { setRequestLocale } from "next-intl/server";

import { AppShell } from "@/components/layout/app-shell";
import { GuestShell } from "@/components/layout/guest-shell";
import { type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import { getMyProfile } from "@/lib/profile/queries";
import { getMyWorkspaces, resolveActiveWorkspace } from "@/lib/workspaces/queries";

/**
 * Signed-in area, plus the pages guests may use (the public library and public songs). Pages
 * that need an account check it themselves (`requireUser`); the proxy redirects early.
 */
export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await getCurrentUser();
  if (!user) return <GuestShell>{children}</GuestShell>;

  const [profile, workspaces] = await Promise.all([
    getMyProfile(user.id),
    getMyWorkspaces(user.id),
  ]);
  const active = await resolveActiveWorkspace(workspaces);

  return (
    <AppShell
      user={{ displayName: profile?.displayName || user.email, email: user.email }}
      workspaces={workspaces.map(({ id, name, slug, type, role }) => ({
        id,
        name,
        slug,
        type,
        role,
      }))}
      activeWorkspaceId={active?.id ?? null}
    >
      {children}
    </AppShell>
  );
}
