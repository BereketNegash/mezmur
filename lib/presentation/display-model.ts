/**
 * Display-side reducer: applies validated presenter messages in order. Messages from an
 * older presenter instance (epoch) or older than the last applied one (seq) are ignored.
 * Partial updates before the first snapshot are ignored; the snapshot carries everything.
 */
import type { DisplayState, PresentationMessage } from "./schema";

export interface DisplayModel {
  state: DisplayState | null;
  epoch: number;
  seq: number;
}

export const emptyDisplayModel: DisplayModel = { state: null, epoch: -1, seq: -1 };

function isNewer(model: DisplayModel, msg: { epoch: number; seq: number }): boolean {
  return msg.epoch > model.epoch || (msg.epoch === model.epoch && msg.seq > model.seq);
}

export function applyMessage(model: DisplayModel, msg: PresentationMessage): DisplayModel {
  switch (msg.type) {
    case "STATE_SNAPSHOT":
      return isNewer(model, msg) ? { state: msg.state, epoch: msg.epoch, seq: msg.seq } : model;
    case "SLIDE_CHANGE":
    case "THEME_CHANGE":
    case "BACKGROUND_CHANGE":
    case "BLACK":
    case "CLEAR":
    case "LOGO": {
      if (!model.state || !isNewer(model, msg) || msg.epoch !== model.epoch) return model;
      const state = { ...model.state };
      if (msg.type === "SLIDE_CHANGE") {
        state.slide = msg.slide;
        state.clear = false;
        state.logo = false;
      } else if (msg.type === "THEME_CHANGE") state.theme = msg.theme;
      else if (msg.type === "BACKGROUND_CHANGE")
        state.theme = { ...state.theme, background: msg.background };
      else if (msg.type === "BLACK") state.black = msg.on;
      else if (msg.type === "CLEAR") state.clear = msg.on;
      else state.logo = msg.on;
      return { state, epoch: msg.epoch, seq: msg.seq };
    }
    default:
      return model;
  }
}

export type ConnectionStatus = "none" | "connected" | "reconnecting" | "disconnected";

/**
 * Presenter-side view of the display connection (heartbeat every 2 s, Spec §9.6):
 * a reply within 5 s = connected, within 15 s = reconnecting, otherwise disconnected.
 */
export function connectionStatus(lastReplyAt: number | null, now: number): ConnectionStatus {
  if (lastReplyAt === null) return "none";
  const age = now - lastReplyAt;
  if (age <= 5_000) return "connected";
  if (age <= 15_000) return "reconnecting";
  return "disconnected";
}
