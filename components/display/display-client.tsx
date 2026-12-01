"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Stage } from "@/components/presentation/stage";
import {
  createPresentationChannel,
  readJson,
  snapshotKey,
  writeJson,
} from "@/lib/presentation/channel";
import {
  applyMessage,
  emptyDisplayModel,
  type DisplayModel,
} from "@/lib/presentation/display-model";
import {
  displayStateSchema,
  PROTOCOL_VERSION,
  STATE_MESSAGES,
  type MessageBody,
  type PresentationMessage,
} from "@/lib/presentation/schema";

const randomId = () => Math.random().toString(36).slice(2, 12);

/** Restores the last known state so a refresh shows the current slide immediately. */
function restore(session: string): DisplayModel {
  const stored = readJson<DisplayModel>(window.sessionStorage, `display:${session}`);
  const mirrored = readJson<{ epoch: number; seq: number; state: unknown }>(
    window.localStorage,
    snapshotKey(session),
  );
  const candidates = [stored, mirrored]
    .filter((c): c is { epoch: number; seq: number; state: unknown } => Boolean(c))
    .map((c) => ({ epoch: c.epoch, seq: c.seq, parsed: displayStateSchema.safeParse(c.state) }))
    .filter((c) => c.parsed.success)
    .sort((a, b) => b.epoch - a.epoch || b.seq - a.seq);
  const best = candidates[0];
  return best?.parsed.success
    ? { state: best.parsed.data, epoch: best.epoch, seq: best.seq }
    : emptyDisplayModel;
}

export function DisplayClient({
  session,
  labels,
}: {
  session: string;
  labels: { waiting: string; fullscreenHint: string };
}) {
  const [model, setModel] = useState<DisplayModel>(emptyDisplayModel);
  const modelRef = useRef(model);
  const [hint, setHint] = useState(true);
  const [cursorHidden, setCursorHidden] = useState(false);

  const update = useCallback(
    (next: DisplayModel) => {
      if (next === modelRef.current) return;
      modelRef.current = next;
      setModel(next);
      writeJson(window.sessionStorage, `display:${session}`, next);
    },
    [session],
  );

  // Sync with the presenter.
  useEffect(() => {
    update(restore(session));
    const sender = `display-${randomId()}`;
    const channel = createPresentationChannel(session);
    let lastHeard = 0;
    const send = (message: MessageBody) =>
      channel.post({
        v: PROTOCOL_VERSION,
        session,
        sender,
        epoch: 0,
        seq: 0,
        ...message,
      } as PresentationMessage);

    const unsubscribe = channel.subscribe((message) => {
      if (message.sender.startsWith("display-")) return;
      lastHeard = Date.now();
      if (message.type === "PING") {
        send({ type: "PONG", replyTo: message.sender });
        if (!modelRef.current.state || message.epoch > modelRef.current.epoch)
          send({ type: "REQUEST_SNAPSHOT" });
        return;
      }
      if (STATE_MESSAGES.has(message.type)) update(applyMessage(modelRef.current, message));
    });

    send({ type: "REQUEST_SNAPSHOT" });
    // Keep asking while we have nothing, or when the presenter has gone quiet (it may have reloaded).
    const timer = setInterval(() => {
      const quiet = Date.now() - lastHeard > 6_000;
      if (!modelRef.current.state || quiet) send({ type: "REQUEST_SNAPSHOT" });
    }, 2_000);

    return () => {
      clearInterval(timer);
      unsubscribe();
      channel.close();
    };
  }, [session, update]);

  // Fullscreen hint and cursor auto-hide.
  useEffect(() => {
    let idle: ReturnType<typeof setTimeout>;
    const wake = () => {
      setCursorHidden(false);
      if (!document.fullscreenElement) setHint(true);
      clearTimeout(idle);
      idle = setTimeout(() => {
        setCursorHidden(true);
        setHint(false);
      }, 3_000);
    };
    const onFullscreen = () => setHint(!document.fullscreenElement);
    wake();
    window.addEventListener("mousemove", wake);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      clearTimeout(idle);
      window.removeEventListener("mousemove", wake);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => setHint(true));
  };

  return (
    <main
      className="relative h-dvh w-screen select-none"
      style={{ cursor: cursorHidden ? "none" : "default" }}
      onClick={toggleFullscreen}
      data-testid="display"
      data-ready={model.state ? "true" : "false"}
    >
      <Stage state={model.state} testIdPrefix="display" emptyLabel={labels.waiting} />
      {hint ? (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-black/70 px-3 py-1.5 text-sm text-white/80">
          {labels.fullscreenHint}
        </div>
      ) : null}
    </main>
  );
}
