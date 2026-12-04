"use client";

// Detects when the site is running inside the Google Play Android app
// (Trusted Web Activity — see ANDROID_PLAY_STORE.md). Play policy: digital
// subscriptions can't be sold in-app outside Google Play Billing, so in the
// app we hide prices, Subscribe/checkout and the Stripe portal. Members who
// subscribed on the website just sign in and get everything.
//
// Signals (either one):
//  - document.referrer is "android-app://<package>" (Chrome sets this when a
//    TWA launches the page)
//  - the app's start URL is "/?twa=1" (set in PWABuilder). Also matched when
//    it is nested in Clerk's ?redirect_url=… on the sign-in redirect.
// Remembered in sessionStorage — NOT a cookie, because the TWA shares its
// cookie jar with the phone's Chrome browser and the website must keep
// selling normally there. Tip: open any page with ?twa=1 in a browser tab to
// preview the app view; it lasts for that tab only.

import { useSyncExternalStore, type ReactNode } from "react";

const KEY = "fp_android_app";
let cached: boolean | undefined;

function detect(): boolean {
  if (cached !== undefined) return cached;
  let inApp = false;
  try {
    inApp = sessionStorage.getItem(KEY) === "1";
  } catch {
    /* storage blocked */
  }
  if (!inApp) {
    let href = location.href;
    try {
      href = decodeURIComponent(href);
    } catch {
      /* malformed URI — use raw */
    }
    inApp =
      document.referrer.startsWith("android-app://") || /[?&]twa=1(?![\w])/.test(href);
    if (inApp) {
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        /* storage blocked — detection still holds for this page load */
      }
    }
  }
  cached = inApp;
  return inApp;
}

/** Plain (non-hook) check, for event handlers. Browser only. */
export function isAndroidAppNow(): boolean {
  return typeof window !== "undefined" && detect();
}

const noopSubscribe = () => () => {};

/**
 * true = inside the Android app, false = normal website,
 * null = not known yet (server render / hydration). Treat null like the app
 * (show no prices) so nothing purchase-related flashes in the app.
 */
export function useIsAndroidApp(): boolean | null {
  return useSyncExternalStore<boolean | null>(noopSubscribe, detect, () => null);
}

/** Renders children only on the website (never in the Android app). */
export function WebOnly({ children }: { children: ReactNode }) {
  return useIsAndroidApp() === false ? <>{children}</> : null;
}

/** Renders children only inside the Android app. */
export function AppOnly({ children }: { children: ReactNode }) {
  return useIsAndroidApp() === true ? <>{children}</> : null;
}
