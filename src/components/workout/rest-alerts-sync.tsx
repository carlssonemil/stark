"use client";

import { useEffect } from "react";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { useTimerStore } from "@/stores/timer-store";

/** Tells the rest timer whether the user wants alerts. */
export function RestAlertsSync() {
  const { restAlerts } = useUserPreferences();

  useEffect(() => {
    useTimerStore.getState().setRestAlerts(restAlerts);
  }, [restAlerts]);

  return null;
}
