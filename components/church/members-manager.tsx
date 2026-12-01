"use client";

import { CopyIcon, LogOutIcon, MailPlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { useDynamicMessage } from "@/components/forms/use-action-form";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useRouter } from "@/i18n/navigation";
import {
  changeRoleAction,
  inviteMemberAction,
  removeMemberAction,
  revokeInviteAction,
} from "@/lib/churches/actions";
import type { Member, OrgRole, PendingInvite } from "@/lib/churches/queries";

const ALL_ROLES: OrgRole[] = ["owner", "admin", "worship_leader", "operator", "musician", "member"];
const INVITE_ROLES: OrgRole[] = ["admin", "worship_leader", "operator", "musician", "member"];

export function MembersManager({
  church,
  members,
  invites,
  me,
}: {
  church: { id: string; name: string; myRole: OrgRole };
  members: Member[];
  invites: PendingInvite[];
  me: string;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const msg = useDynamicMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<{ kind: "remove" | "leave"; member: Member } | null>(null);
  const canManage = church.myRole === "owner" || church.myRole === "admin";
  const roleLabel = (r: OrgRole) => t(`workspace.roles.${r}`);

  const editable = (m: Member) =>
    canManage && m.userId !== me && !(church.myRole === "admin" && m.role === "owner");
  const roleOptions =
    church.myRole === "owner" ? ALL_ROLES : ALL_ROLES.filter((r) => r !== "owner");

  const changeRole = (m: Member, role: string) =>
    startTransition(async () => {
      const result = await changeRoleAction(church.id, m.userId, role);
      if (result.ok) toast.success(t("church.members.roleChanged"));
      else toast.error(msg(result.message));
      router.refresh();
    });

  const remove = (m: Member) =>
    startTransition(async () => {
      const result = await removeMemberAction(church.id, m.userId);
      setConfirm(null);
      if (!result.ok) return void toast.error(msg(result.message));
      if (m.userId === me) router.push("/dashboard");
      else {
        toast.success(t("church.members.removed", { name: m.displayName }));
        router.refresh();
      }
    });

  const self = members.find((m) => m.userId === me);

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("church.members.title")}</CardTitle>
          <CardDescription>{t("church.members.count", { count: members.length })}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border" data-testid="members-list">
            {members.map((m) => (
              <li
                key={m.userId}
                className="flex flex-wrap items-center gap-3 py-3"
                data-testid="member-row"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text">
                  {Array.from(m.displayName)[0] ?? "?"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.displayName}</span>
                  {m.userId === me ? (
                    <Badge variant="accent">{t("church.members.you")}</Badge>
                  ) : null}
                </span>
                {editable(m) ? (
                  <Select
                    value={m.role}
                    onValueChange={(role) => changeRole(m, role)}
                    disabled={pending}
                  >
                    <SelectTrigger
                      className="h-9 w-48"
                      aria-label={t("church.members.changeRole", { name: m.displayName })}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roleOptions.map((r) => (
                        <SelectItem key={r} value={r}>
                          {roleLabel(r)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge data-testid="member-role">{roleLabel(m.role)}</Badge>
                )}
                {editable(m) ? (
                  <IconButton
                    label={`${t("church.members.remove")}: ${m.displayName}`}
                    onClick={() => setConfirm({ kind: "remove", member: m })}
                  >
                    <Trash2Icon />
                  </IconButton>
                ) : null}
              </li>
            ))}
          </ul>
          {self ? (
            <div className="mt-4 flex justify-end">
              <Button
                variant="ghost"
                className="text-danger"
                onClick={() => setConfirm({ kind: "leave", member: self })}
              >
                <LogOutIcon aria-hidden />
                {t("church.members.leave")}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canManage ? <InviteCard churchId={church.id} /> : null}

      {canManage && invites.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("church.members.pending")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border" data-testid="pending-invites">
              {invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate">{invite.email}</span>
                  <Badge>{roleLabel(invite.role)}</Badge>
                  <span className="text-xs text-text-muted">
                    {t("church.members.expires", {
                      date: format.dateTime(new Date(invite.expiresAt), { dateStyle: "medium" }),
                    })}
                  </span>
                  <IconButton
                    label={t("church.members.revoke")}
                    onClick={() =>
                      startTransition(async () => {
                        const r = await revokeInviteAction(invite.id);
                        if (r.ok) toast.success(t("church.members.revoked"));
                        router.refresh();
                      })
                    }
                  >
                    <XIcon />
                  </IconButton>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm?.kind === "leave"
            ? t("church.members.leaveConfirm", { church: church.name })
            : t("church.members.removeConfirm", {
                name: confirm?.member.displayName ?? "",
                church: church.name,
              })
        }
        description={
          confirm?.kind === "leave" ? t("church.members.leaveBody") : t("church.members.removeBody")
        }
        confirmLabel={
          confirm?.kind === "leave" ? t("church.members.leave") : t("church.members.remove")
        }
        cancelLabel={t("common.cancel")}
        destructive
        pending={pending}
        onConfirm={() => {
          if (confirm) remove(confirm.member);
        }}
      />
    </div>
  );
}

function InviteCard({ churchId }: { churchId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<OrgRole>("member");
  const [result, setResult] = useState<{ link: string; emailed: boolean; email: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await inviteMemberAction(churchId, email, role);
      if (!r.ok) {
        const keys = {
          invalid: "auth.validation.emailInvalid",
          notAllowed: "church.errors.notAllowed",
          alreadyInvited: "church.errors.alreadyInvited",
          alreadyMember: "church.errors.alreadyInvited",
          rateLimited: "common.errors.rateLimited",
          failed: "common.errors.generic",
        } as const;
        setError(t(keys[r.error]));
        return;
      }
      setResult({ link: r.link, emailed: r.emailed, email });
      if (r.emailed) toast.success(t("church.members.invited", { email }));
      setEmail("");
      router.refresh();
    });
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.link);
      toast.success(t("church.members.copied"));
    } catch {
      // Clipboard blocked: the link is selectable in the field.
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("church.members.invite")}</CardTitle>
        <CardDescription>{t("church.members.inviteDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <form
          onSubmit={send}
          className="grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-end"
          data-testid="invite-form"
        >
          <FormField id="invite-email" label={t("church.members.email")}>
            {(aria) => (
              <Input
                {...aria}
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            )}
          </FormField>
          <FormField id="invite-role" label={t("church.members.role")}>
            {(aria) => (
              <Select value={role} onValueChange={(v) => setRole(v as OrgRole)}>
                <SelectTrigger {...aria} data-testid="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INVITE_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`workspace.roles.${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
          <Button type="submit" loading={pending} data-testid="invite-send">
            <MailPlusIcon aria-hidden />
            {t("church.members.send")}
          </Button>
        </form>
        <p className="text-xs text-text-muted">{t(`church.roles.${role}`)}</p>
        {result ? (
          <div className="grid gap-2 rounded-md border border-border bg-surface-sunken p-3">
            {!result.emailed ? (
              <p className="text-sm text-warning">
                {t("church.members.notEmailed", { email: result.email })}
              </p>
            ) : null}
            <span className="text-xs text-text-muted">{t("church.members.inviteLink")}</span>
            <div className="flex gap-2">
              <Input
                readOnly
                value={result.link}
                onFocus={(e) => e.currentTarget.select()}
                data-testid="invite-link"
              />
              <Button type="button" variant="secondary" onClick={() => void copy()}>
                <CopyIcon aria-hidden />
                {t("church.members.copy")}
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
