"use client";

import { useEffect } from "react";

import { SW_URL } from "@/lib/offline/constants";

/**
 * Registers the service worker in production builds (development stays network-only so
 * code changes are never hidden by a cache).
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(SW_URL, { scope: "/" }).catch(() => {
      // Offline mode is unavailable; everything else keeps working.
    });
  }, []);
  return null;
}
