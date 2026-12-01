/**
 * Transport between the presenter and display windows (Spec §9.6): BroadcastChannel where
 * available, otherwise localStorage "storage" events. Both sit behind one interface and
 * only ever deliver messages that pass schema validation.
 */
import { parseMessage, type PresentationMessage } from "./schema";

export interface PresentationChannel {
  readonly kind: "broadcast" | "storage";
  post(message: PresentationMessage): void;
  subscribe(listener: (message: PresentationMessage) => void): () => void;
  close(): void;
}

export const channelName = (session: string) => `mezmur-presentation-${session}`;
export const snapshotKey = (session: string) => `${channelName(session)}:snapshot`;

export class BroadcastPresentationChannel implements PresentationChannel {
  readonly kind = "broadcast" as const;
  private readonly channel: BroadcastChannel;

  constructor(private readonly session: string) {
    this.channel = new BroadcastChannel(channelName(session));
  }

  post(message: PresentationMessage): void {
    this.channel.postMessage(message);
  }

  subscribe(listener: (message: PresentationMessage) => void): () => void {
    const handler = (event: MessageEvent) => {
      const message = parseMessage(event.data);
      if (message && message.session === this.session) listener(message);
    };
    this.channel.addEventListener("message", handler);
    return () => this.channel.removeEventListener("message", handler);
  }

  close(): void {
    this.channel.close();
  }
}

/** Fallback: each message is written to localStorage; other windows get a "storage" event. */
export class StoragePresentationChannel implements PresentationChannel {
  readonly kind = "storage" as const;
  private readonly key: string;
  private counter = 0;

  constructor(
    private readonly session: string,
    private readonly target: Pick<Window, "addEventListener" | "removeEventListener"> = window,
    private readonly storage: Pick<Storage, "setItem"> = window.localStorage,
  ) {
    this.key = `${channelName(session)}:message`;
  }

  post(message: PresentationMessage): void {
    try {
      // The nonce guarantees a change event even if the same message is sent twice.
      this.counter += 1;
      this.storage.setItem(
        this.key,
        JSON.stringify({ message, nonce: `${Date.now()}-${this.counter}` }),
      );
    } catch {
      // Storage full or blocked: nothing else we can do in this transport.
    }
  }

  subscribe(listener: (message: PresentationMessage) => void): () => void {
    const handler = (event: Event) => {
      const { key, newValue } = event as StorageEvent;
      if (key !== this.key || !newValue) return;
      try {
        const message = parseMessage((JSON.parse(newValue) as { message: unknown }).message);
        if (message && message.session === this.session) listener(message);
      } catch {
        // Ignore malformed entries.
      }
    };
    this.target.addEventListener("storage", handler);
    return () => this.target.removeEventListener("storage", handler);
  }

  close(): void {}
}

export function createPresentationChannel(session: string): PresentationChannel {
  if (typeof BroadcastChannel === "function") {
    try {
      return new BroadcastPresentationChannel(session);
    } catch {
      // Fall through to the storage transport.
    }
  }
  return new StoragePresentationChannel(session);
}

/** Small safe wrappers: storage can be unavailable (private mode, policies). */
export function readJson<T>(storage: Storage | undefined, key: string): T | null {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJson(storage: Storage | undefined, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Best effort.
  }
}
