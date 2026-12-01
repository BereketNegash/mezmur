"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import type { Service } from "@/lib/services/schema";

import type { OfflinePackage } from "./package";

/** A planner's offline edits kept after the server's newer version won (Spec §9.8). */
export interface OfflineDraft {
  serviceId: string;
  service: Service;
  savedAt: string;
}

interface OfflineDB extends DBSchema {
  packages: { key: string; value: OfflinePackage };
  drafts: { key: string; value: OfflineDraft };
}

let db: Promise<IDBPDatabase<OfflineDB>> | null = null;

function open() {
  db ??= openDB<OfflineDB>("mezmur-offline", 1, {
    upgrade(database) {
      database.createObjectStore("packages", { keyPath: "serviceId" });
      database.createObjectStore("drafts", { keyPath: "serviceId" });
    },
  });
  return db;
}

export const offlineSupported = () =>
  typeof window !== "undefined" &&
  "indexedDB" in window &&
  "caches" in window &&
  "serviceWorker" in navigator;

export async function getPackage(serviceId: string): Promise<OfflinePackage | undefined> {
  if (!offlineSupported()) return undefined;
  try {
    return await (await open()).get("packages", serviceId);
  } catch {
    return undefined;
  }
}

export async function listPackages(): Promise<OfflinePackage[]> {
  if (!offlineSupported()) return [];
  try {
    return await (await open()).getAll("packages");
  } catch {
    return [];
  }
}

export async function putPackage(pkg: OfflinePackage): Promise<void> {
  await (await open()).put("packages", pkg);
}

export async function deletePackage(serviceId: string): Promise<void> {
  await (await open()).delete("packages", serviceId);
}

export async function getDraft(serviceId: string): Promise<OfflineDraft | undefined> {
  if (!offlineSupported()) return undefined;
  try {
    return await (await open()).get("drafts", serviceId);
  } catch {
    return undefined;
  }
}

export async function putDraft(draft: OfflineDraft): Promise<void> {
  await (await open()).put("drafts", draft);
}

export async function deleteDraft(serviceId: string): Promise<void> {
  await (await open()).delete("drafts", serviceId);
}
