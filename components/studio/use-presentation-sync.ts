"use client";

import { useEffect, useRef, useState } from "react";

import {
  createPresentationChannel,
  snapshotKey,
  writeJson,
  type PresentationChannel,
} from "@/lib/presentation/channel";
import { connectionStatus, type ConnectionStatus } from "@/lib/presentation/display-model";
import {
  PROTOCOL_VERSION,
  type DisplayState,
  type MessageBody,
  type PresentationMessage,
} from "@/lib/presentation/schema";
import { diffDisplayStates } from "@/lib/presentation/sync";

const HEARTBEAT_MS = 2_000;

let instances = 0;
/** Strictly increasing per page, even for two instances in the same millisecond. */
const nextEpoch = () => Date.now() * 1000 + (instances++ % 1000);

/**
 * Presenter side of the sync protocol: sends state changes, answers snapshot requests,
 * runs the heartbeat and reports the display connection status. The latest snapshot is
 * mirrored to localStorage so a refreshed display can show it before anything else.
 */
export function usePresentationSync(
  session: string,
  state: DisplayState,
  enabled: boolean,
): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>("none");
  const channelRef = useRef<PresentationChannel | null>(null);
  const identity = useRef<{ sender: string; epoch: number } | null>(null);
  const seq = useRef(0);
  const latest = useRef(state);
  const lastSent = useRef<DisplayState | null>(null);
  const lastReply = useRef<number | null>(null);

  const post = (body: MessageBody) => {
    const channel = channelRef.current;
    const id = identity.current;
    if (!channel || !id) return;
    seq.current += 1;
    channel.post({
      v: PROTOCOL_VERSION,
      session,
      sender: id.sender,
      epoch: id.epoch,
      seq: seq.current,
      ...body,
    } as PresentationMessage);
  };

  const mirror = (next: DisplayState) => {
    const id = identity.current;
    if (id)
      writeJson(window.localStorage, snapshotKey(session), {
        epoch: id.epoch,
        seq: seq.current,
        state: next,
      });
  };

  useEffect(() => {
    latest.current = state;
  });

  // Open the channel, answer requests, heartbeat.
  useEffect(() => {
    if (!enabled || !session) return;
    identity.current = {
      sender: `presenter-${Math.random().toString(36).slice(2, 10)}`,
      epoch: nextEpoch(),
    };
    seq.current = 0;
    lastSent.current = null;
    const channel = createPresentationChannel(session);
    channelRef.current = channel;

    const unsubscribe = channel.subscribe((message) => {
      if (message.type === "REQUEST_SNAPSHOT") {
        post({ type: "STATE_SNAPSHOT", state: latest.current });
        lastSent.current = latest.current;
        mirror(latest.current);
      } else if (message.type === "PONG" && message.replyTo === identity.current?.sender) {
        lastReply.current = Date.now();
      }
    });

    // A new presenter instance announces itself so an open display switches to it at once.
    post({ type: "STATE_SNAPSHOT", state: latest.current });
    lastSent.current = latest.current;
    mirror(latest.current);

    const heartbeat = setInterval(() => post({ type: "PING" }), HEARTBEAT_MS);
    const tick = setInterval(
      () => setStatus(connectionStatus(lastReply.current, Date.now())),
      1_000,
    );
    return () => {
      clearInterval(heartbeat);
      clearInterval(tick);
      unsubscribe();
      channel.close();
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, enabled]);

  // Send only what changed.
  useEffect(() => {
    if (!enabled || !channelRef.current) return;
    const messages = diffDisplayStates(lastSent.current, state);
    if (messages.length === 0) return;
    for (const message of messages) post(message);
    lastSent.current = state;
    mirror(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, enabled]);

  return status;
}
