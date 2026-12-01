"use client";

import { useEffect, useState } from "react";

import { DisplayClient } from "@/components/display/display-client";

/** The display page saved for offline use; its session comes from `?session=`. */
export function OfflineDisplay({
  labels,
}: {
  labels: { waiting: string; fullscreenHint: string };
}) {
  const [session, setSession] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("session") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address
    if (/^[A-Za-z0-9_-]{8,64}$/.test(id)) setSession(id);
  }, []);
  return session ? (
    <DisplayClient session={session} labels={labels} />
  ) : (
    <main className="h-dvh bg-black" data-testid="display" />
  );
}
