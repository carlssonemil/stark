"use client";

import { useEffect } from "react";
import { useTimerStore } from "@/stores/timer-store";

/** Keeps the rest timer ticking, and corrects it when the app is opened again. */
export function useRestClock(): { remaining: number; sessionExerciseId: string | null } {
  const { remaining, sessionExerciseId, isRunning, sync } = useTimerStore();

  useEffect(() => {
    if (!isRunning) return;
    sync();
    // Twice a second, so the display never skips a number.
    const interval = setInterval(sync, 500);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [isRunning, sync]);

  return { remaining, sessionExerciseId };
}
