"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { workingSets } from "@/lib/workout/items";
import { useWorkoutStore } from "@/stores/workout-store";

/**
 * What to tell the summary when the exercises differ from the template's. Their
 * order doesn't matter. Exercises you skipped are passed on too: they disappear
 * from the workout when it ends, but that doesn't mean they should leave the template.
 */
function changeQuery(): string {
  const { templateId, exercises, initialTemplateExerciseIds: planned } = useWorkoutStore.getState();
  if (templateId === null) return "";
  const isDone = (e: (typeof exercises)[number]) => workingSets(e).some((s) => s.completed);
  const now = exercises
    .filter((e) => isDone(e) || planned.includes(e.exerciseId))
    .map((e) => e.exerciseId)
    .toSorted();
  const before = planned.toSorted();
  if (now.length === before.length && now.every((id, i) => id === before[i])) return "";
  const skipped = exercises.filter((e) => !isDone(e) && planned.includes(e.exerciseId)).map((e) => e.exerciseId);
  return `?changed=1${skipped.length > 0 ? `&skipped=${skipped.join(",")}` : ""}`;
}

/** Saves the workout and moves on to the rating. */
export function useEndWorkout() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  const end = async () => {
    setState("saving");
    // Ending empties the store.
    const query = changeQuery();
    try {
      const id = await useWorkoutStore.getState().endWorkout();
      router.replace(id ? `/workout/rate/${id}${query}` : "/");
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
