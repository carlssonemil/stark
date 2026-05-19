"use client";

import { useEffect } from "react";
import { subscribeToPush } from "@/lib/push-subscription";

export function PushSubscriptionSync() {
  useEffect(() => {
    subscribeToPush();
  }, []);
  return null;
}
