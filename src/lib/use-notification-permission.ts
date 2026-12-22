"use client";

import { useState, useSyncExternalStore } from "react";
import { subscribeToPush } from "@/lib/push-subscription";

type Permission = NotificationPermission | "unsupported";

const read = (): Permission => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);
/** You can change it outside the app, so it's read again when you come back. */
const onReturn = (check: () => void) => {
  document.addEventListener("visibilitychange", check);
  return () => document.removeEventListener("visibilitychange", check);
};

/** Null until the page runs in the browser. `ask` resolves to true when notifications are allowed. */
export function useNotificationPermission(): { permission: Permission | null; ask: () => Promise<boolean> } {
  const permission = useSyncExternalStore<Permission | null>(onReturn, read, () => null);
  const [, checkAgain] = useState(0);

  const ask = async () => {
    const result = await Notification.requestPermission();
    checkAgain((n) => n + 1);
    if (result === "granted") await subscribeToPush();
    return result === "granted";
  };
  return { permission, ask };
}
