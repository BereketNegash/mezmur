"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { useDynamicMessage } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";
import { useRouter } from "@/i18n/navigation";
import { acceptInviteAction } from "@/lib/churches/actions";

export function AcceptInvite({ token, church }: { token: string; church: string }) {
  const t = useTranslations("invite");
  const msg = useDynamicMessage();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-3">
      {error ? <Alert>{msg(error)}</Alert> : null}
      <Button
        size="lg"
        loading={pending}
        data-testid="accept-invite"
        onClick={() =>
          startTransition(async () => {
            const result = await acceptInviteAction(token);
            if (result.ok) router.push("/dashboard?notice=joined");
            else setError(result.message);
          })
        }
      >
        {t("accept", { church })}
      </Button>
    </div>
  );
}
