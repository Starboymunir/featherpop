"use client";

// Invisible. When the app opens on a device that has the daily reminder on,
// tells the server (once a day) that the family showed up — see pushHeartbeat.
// Only while signed in: signed out, the server cannot tell whose device it is.

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { pushHeartbeat } from "@/lib/push-client";

export function PushKeeper() {
  const { isSignedIn } = useAuth();
  useEffect(() => {
    if (isSignedIn) pushHeartbeat().catch(() => {});
  }, [isSignedIn]);
  return null;
}
