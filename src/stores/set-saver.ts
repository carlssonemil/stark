import { createClient } from "@/lib/db/client";
import type { WorkoutSet } from "./workout-store";

type SetSaverOptions = {
  /** The set as it is right now, or undefined when it has been deleted. */
  find: (localId: string) => { sessionExerciseId: string; set: WorkoutSet } | undefined;
  patch: (localId: string, changes: Partial<WorkoutSet>) => void;
};

const TYPING_DELAY_MS = 300;

/**
 * Saves sets one write at a time and in order. Each write sends the set as it
 * looks when the write starts, so the last thing the user tapped always wins,
 * even if they tapped it while an earlier write was still running.
 */
export function createSetSaver({ find, patch }: SetSaverOptions) {
  const queues = new Map<string, Promise<unknown>>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Database ids, which are also needed after a set has left the screen. */
  const ids = new Map<string, string>();
  /** What the database says about each set being finished. */
  const finishedInDb = new Map<string, string | null>();
  /** Sets whose last write failed. */
  const unsaved = new Set<string>();

  function enqueue<T>(localId: string, task: () => Promise<T>): Promise<T> {
    const run = (queues.get(localId) ?? Promise.resolve()).then(task);
    queues.set(localId, run);
    const cleanUp = () => {
      if (queues.get(localId) === run) queues.delete(localId);
    };
    run.then(cleanUp, cleanUp);
    return run;
  }

  async function write(localId: string): Promise<boolean> {
    const found = find(localId);
    if (!found) return true;
    const { sessionExerciseId, set } = found;
    const completedAt = set.completed ? (set.completedAt ?? new Date().toISOString()) : null;
    const row = {
      set_number: set.setNumber,
      weight: set.weight,
      reps: set.reps,
      rir: set.rir,
      is_warmup: set.isWarmup,
      duration_seconds: set.durationSeconds,
      distance: set.distance,
      incline: set.incline,
      completed_at: completedAt,
    };

    const db = createClient();
    const id = set.dbId ?? ids.get(localId);
    if (id) {
      const { error } = await db.from("sets").update(row).eq("id", id);
      if (error) return false;
    } else {
      const { data, error } = await db
        .from("sets")
        .insert({ session_exercise_id: sessionExerciseId, ...row })
        .select("id")
        .single();
      if (error || !data) return false;
      ids.set(localId, data.id);
      patch(localId, { dbId: data.id });
    }
    finishedInDb.set(localId, completedAt);
    return true;
  }

  function cancelTimer(localId: string) {
    clearTimeout(timers.get(localId));
    timers.delete(localId);
  }

  /** Saves now. Resolves to false when it failed. */
  function save(localId: string): Promise<boolean> {
    cancelTimer(localId);
    const run: Promise<boolean> = enqueue(localId, async () => {
      const ok = await write(localId).catch(() => false);
      if (ok) {
        unsaved.delete(localId);
        return true;
      }
      unsaved.add(localId);
      // A newer change is waiting, and it saves everything again.
      const isLatest = queues.get(localId) === run;
      const inDb = finishedInDb.get(localId);
      if (isLatest && inDb !== undefined) {
        patch(localId, { completed: inDb !== null, completedAt: inDb });
      }
      return false;
    });
    return run;
  }

  return {
    save,

    /** Saves shortly, so typing doesn't send every digit. */
    saveSoon(localId: string) {
      cancelTimer(localId);
      timers.set(localId, setTimeout(() => void save(localId), TYPING_DELAY_MS));
    },

    /** Call before changing whether a set is finished, so a failed save can go back to it. */
    rememberFinished(set: WorkoutSet) {
      if (!finishedInDb.has(set.localId)) {
        finishedInDb.set(set.localId, set.completed ? (set.completedAt ?? new Date().toISOString()) : null);
      }
    },

    /** Deletes the row, after any write that is still running. Resolves to false when it failed. */
    remove(set: WorkoutSet): Promise<boolean> {
      cancelTimer(set.localId);
      return enqueue(set.localId, async () => {
        const id = set.dbId ?? ids.get(set.localId);
        if (!id) return true;
        const { error } = await createClient().from("sets").delete().eq("id", id);
        if (error) return false;
        unsaved.delete(set.localId);
        return true;
      });
    },

    /** Waits for every pending save, and tries the failed ones once more. */
    async flush(): Promise<void> {
      for (const localId of new Set([...timers.keys(), ...unsaved])) void save(localId);
      while (queues.size > 0) await Promise.allSettled([...queues.values()]);
    },

    clear() {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      ids.clear();
      finishedInDb.clear();
      unsaved.clear();
    },
  };
}
