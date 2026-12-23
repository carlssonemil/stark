import { useEffect, useRef, useState } from "react";

import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { loadEarlierBests, type EarlierBests } from "@/lib/workout/new-best";
import type { WorkoutExercise } from "@/stores/workout-store";

/** Your best sets before this workout, by exercise id. They load in the background, and the workout works without them. */
export function useEarlierBests(exercises: WorkoutExercise[]): Map<string, EarlierBests> {
  const [bests, setBests] = useState(new Map<string, EarlierBests>());
  const asked = useRef(new Set<string>());
  const ids = exercises.filter((e) => e.trackingType === "weight_reps").map((e) => e.exerciseId).join();

  useEffect(() => {
    const missing = [...new Set(ids.split(","))].filter((id) => id && !asked.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => asked.current.add(id));
    const load = async () => {
      const user = await getCurrentUser();
      if (!user) return;
      const loaded = await loadEarlierBests(createClient(), user.id, missing);
      setBests((before) => new Map([...before, ...loaded]));
    };
    load().catch(() => missing.forEach((id) => asked.current.delete(id)));
  }, [ids]);

  return bests;
}
