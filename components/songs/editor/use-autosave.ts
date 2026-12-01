"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** What a save function returns. `error: "conflict"` pauses autosave until resolved. */
export type AutosaveResult = { ok: true } | { ok: false; error: string };

export type SaveStatus =
  "saved" | "unsaved" | "saving" | "offline" | "error" | "needsTitle" | "notAllowed" | "conflict";

/**
 * Debounced autosave (Spec §9.1). Saves `value` after `delay` ms without changes, never
 * runs two saves at once, waits while offline and retries when the connection returns.
 * `canSave` gates saving (e.g. a song needs a title first).
 */
export function useAutosave<T, R extends AutosaveResult = AutosaveResult>({
  value,
  save,
  canSave,
  initiallySaved,
  delay = 1200,
  onSaved,
}: {
  value: T;
  save: (value: T) => Promise<R>;
  canSave: boolean;
  initiallySaved: boolean;
  delay?: number;
  onSaved?: (result: Extract<R, { ok: true }>) => void;
}) {
  const serialized = JSON.stringify(value);
  // What the server has. State (for rendering) mirrored in a ref (for callbacks).
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(
    initiallySaved ? serialized : null,
  );
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<"error" | "offline" | "notAllowed" | "conflict" | null>(
    null,
  );
  const savedRef = useRef(savedSnapshot);
  const latest = useRef({ value, serialized });
  const inFlight = useRef(false);

  useLayoutEffect(() => {
    latest.current = { value, serialized };
  });

  const run = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) return false;
    const { value: snapshot, serialized: sent } = latest.current;
    if (sent === savedRef.current) return true;
    if (!navigator.onLine) {
      setFailure("offline");
      return false;
    }
    inFlight.current = true;
    setSaving(true);
    let result: R | null = null;
    try {
      result = await save(snapshot);
    } catch {
      // The request never completed (network drop or server crash).
    }
    inFlight.current = false;
    setSaving(false);
    if (!result) {
      setFailure(navigator.onLine ? "error" : "offline");
      return false;
    }
    if (!result.ok) {
      setFailure(
        result.error === "notAllowed" || result.error === "conflict" ? result.error : "error",
      );
      return false;
    }
    setFailure(null);
    savedRef.current = sent;
    setSavedSnapshot(sent); // re-runs the scheduling effect if edits arrived meanwhile
    onSaved?.(result as Extract<R, { ok: true }>);
    return latest.current.serialized === sent;
  }, [onSaved, save]);

  const dirty = serialized !== savedSnapshot;

  // Schedule a save after each change (and after a save that raced with new edits).
  useEffect(() => {
    if (!dirty || !canSave || saving || failure === "notAllowed" || failure === "conflict") return;
    const timer = setTimeout(() => void run(), delay);
    return () => clearTimeout(timer);
  }, [serialized, dirty, canSave, saving, failure, delay, run]);

  // Retry when the connection comes back; show "offline" when it drops with unsaved edits.
  useEffect(() => {
    const online = () => {
      setFailure((f) => (f === "offline" ? null : f));
    };
    const offline = () => {
      if (latest.current.serialized !== savedRef.current) setFailure("offline");
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (latest.current.serialized !== savedRef.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  let status: SaveStatus;
  if (failure) status = failure;
  else if (saving) status = "saving";
  else if (!dirty) status = "saved";
  else if (!canSave) status = "needsTitle";
  else status = "unsaved";

  /** Save now (e.g. before leaving). Resolves true when everything is saved. */
  const flush = useCallback(async () => {
    setFailure((f) => (f === "error" ? null : f));
    return run();
  }, [run]);

  /** After the user chose how to resolve a conflict: clear it and save again. */
  const retry = useCallback(async () => {
    setFailure(null);
    return run();
  }, [run]);

  /** Treat `value` as what the server has (e.g. after reloading the other version). */
  const markSaved = useCallback((v: T) => {
    const sent = JSON.stringify(v);
    savedRef.current = sent;
    setSavedSnapshot(sent);
    setFailure(null);
  }, []);

  return { status, dirty, flush, retry, markSaved };
}
