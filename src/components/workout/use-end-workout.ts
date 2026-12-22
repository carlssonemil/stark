"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { useWorkoutStore } from "@/stores/workout-store";

/** Whether the exercises differ from the template's. Their order doesn't matter. */
function hasChangedExercises() {
  const { templateId, exercises, initialTemplateExerciseIds } = useWorkoutStore.getState();
  if (templateId === null) return false;
  const now = exercises.map((e) => e.exerciseId).toSorted();
  const before = initialTemplateExerciseIds.toSorted();
  return now.length !== before.length || now.some((id, i) => id !== before[i]);
}

/** Saves the workout and moves on to the rating. */
export function useEndWorkout() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  const end = async () => {
    setState("saving");
    // Ending empties the store.
    const changed = hasChangedExercises();
    try {
      const id = await useWorkoutStore.getState().endWorkout();
      router.replace(id ? `/workout/rate/${id}${changed ? "?changed=1" : ""}` : "/");
    } catch {
      setState("failed");
    }
  };

  const discard = async () => {
    const { sessionId, cancelWorkout } = useWorkoutStore.getState();
    await cancelWorkout();
    router.replace(`/?discarded=${sessionId}`);
  };

  return { state, end, discard, goBack: () => setState("idle") };
}
