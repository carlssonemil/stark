import { getCurrentUser } from "./auth/browser-session";
import { createClient } from "./db/client";

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const arr = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) arr[i] = rawData.charCodeAt(i);
  return arr.buffer;
}

async function thisDevice(): Promise<PushSubscription | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager?.getSubscription()) ?? null;
}

/**
 * Stops alerts on this device, so the next person using it doesn't get yours.
 * The saved address is removed the next time an alert can't be delivered.
 */
export async function unsubscribeFromPush(): Promise<void> {
  try {
    await (await thisDevice())?.unsubscribe();
  } catch {
    // Signing out matters more
  }
}

/** Stops alerts on every device but this one. */
export async function unsubscribeOtherDevices(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't stop alerts without a login");
  const here = await thisDevice();
  const others = createClient().from("push_subscriptions").delete().eq("user_id", user.id);
  await (here ? others.neq("endpoint", here.endpoint) : others).throwOnError();
}

export async function subscribeToPush(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    Notification.permission !== "granted"
  ) {
    return false;
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    const sub = existing ?? await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!
      ),
    });

    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });

    return true;
  } catch {
    return false;
  }
}
