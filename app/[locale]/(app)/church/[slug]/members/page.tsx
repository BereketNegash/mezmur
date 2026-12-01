import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import { MembersManager } from "@/components/church/members-manager";
import { type AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth/session";
import { getChurchBySlug, getMembers, getOpenInvites } from "@/lib/churches/queries";

export default async function MembersPage({
  params,
}: PageProps<"/[locale]/church/[slug]/members">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as AppLocale);
  const user = await requireUser(locale as AppLocale);
  const church = await getChurchBySlug(slug, user.id);
  if (!church) notFound();
  const [members, invites] = await Promise.all([getMembers(church.id), getOpenInvites(church.id)]);
  return (
    <MembersManager
      church={{ id: church.id, name: church.name, myRole: church.myRole }}
      members={members}
      invites={invites}
      me={user.id}
    />
  );
}
