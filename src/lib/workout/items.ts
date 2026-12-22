import { joinNames } from "@/lib/format";
import type { WorkoutExercise, WorkoutSet } from "@/stores/workout-store";

/** One thing to do in a workout: an exercise, or a superset as a whole. */
export type WorkoutItem = {
  /** The first member's `sessionExerciseId`. */
  key: string;
  name: string;
  members: WorkoutExercise[];
  isSuperset: boolean;
  /** Working sets, or rounds for a superset. */
  total: number;
  done: number;
};

export type Step = {
  exercise: WorkoutExercise;
  set: WorkoutSet;
  /** 1 for the first working set. Warm-ups are counted on their own. */
  position: number;
  /** False when another member of the superset comes right after, without rest. */
  endsRound: boolean;
};

export const workingSets = (e: WorkoutExercise) => e.sets.filter((s) => !s.isWarmup);
export const warmupSets = (e: WorkoutExercise) => e.sets.filter((s) => s.isWarmup);

export function getItems(exercises: WorkoutExercise[]): WorkoutItem[] {
  const groups = new Map<string, WorkoutExercise[]>();
  for (const e of exercises) {
    const id = e.supersetGroup === null ? e.sessionExerciseId : `superset ${e.supersetGroup}`;
    groups.set(id, [...(groups.get(id) ?? []), e]);
  }
  return [...groups.values()].map((members) => {
    const total = Math.max(0, ...members.map((m) => workingSets(m).length));
    // A round is done when everyone who has a set in it has finished it.
    const done = Array.from({ length: total }, (_, round) =>
      members.every((m) => workingSets(m)[round]?.completed ?? true)
    ).filter(Boolean).length;
    return {
      key: members[0].sessionExerciseId,
      name: joinNames(members.map((m) => m.name)),
      members,
      isSuperset: members.length > 1,
      total,
      done,
    };
  });
}

/** The first unfinished set, going round by round. */
function firstOpen(lists: { exercise: WorkoutExercise; sets: WorkoutSet[] }[]): Step | null {
  const rounds = Math.max(0, ...lists.map((l) => l.sets.length));
  for (let round = 0; round < rounds; round++) {
    const open = lists.filter((l) => l.sets[round] && !l.sets[round].completed);
    if (open.length > 0) {
      const { exercise, sets } = open[0];
      return { exercise, set: sets[round], position: round + 1, endsRound: open.length === 1 };
    }
  }
  return null;
}

/** The set to do now, or null when the item is done. Warm-ups come first, unless they were skipped. */
export function nextStep(item: WorkoutItem): Step | null {
  const working = firstOpen(item.members.map((exercise) => ({ exercise, sets: workingSets(exercise) })));
  if (!working) return null;
  const warmup = firstOpen(
    item.members
      .filter((m) => !workingSets(m).some((s) => s.completed))
      .map((exercise) => ({ exercise, sets: warmupSets(exercise) }))
  );
  return warmup ?? working;
}

/** Seconds to rest once `step` is finished. Null means going straight on. */
export function restAfter(item: WorkoutItem, step: Step): number | null {
  if (!step.endsRound || step.exercise.restSeconds <= 0) return null;
  const finished = item.members.map((m) => ({
    ...m,
    sets: m.sets.map((s) => (s.localId === step.set.localId ? { ...s, completed: true } : s)),
  }));
  return nextStep({ ...item, members: finished }) ? step.exercise.restSeconds : null;
}

/** The next unfinished item after the current one, starting over from the top. */
export function suggestNext(items: WorkoutItem[], currentKey: string): WorkoutItem | null {
  const current = items.findIndex((i) => i.key === currentKey);
  const inOrder = [...items.slice(current + 1), ...items.slice(0, current + 1)];
  return inOrder.find((i) => nextStep(i) !== null) ?? null;
}
