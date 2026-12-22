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

/** A certain set as a step, for sets that are done or picked out of order. */
export function stepFor(item: WorkoutItem, localId: string): Step | null {
  for (const exercise of item.members) {
    const set = exercise.sets.find((s) => s.localId === localId);
    if (!set) continue;
    const sameKind = set.isWarmup ? warmupSets : workingSets;
    const round = sameKind(exercise).indexOf(set);
    const endsRound = item.members.every((m) => m === exercise || (sameKind(m)[round]?.completed ?? true));
    return { exercise, set, position: round + 1, endsRound };
  }
  return null;
}

/** What comes after `step` in the same item. */
export function stepAfter(item: WorkoutItem, step: Step): Step | null {
  const members = item.members.map((m) => ({
    ...m,
    sets: m.sets.map((s) => (s.localId === step.set.localId ? { ...s, completed: true } : s)),
  }));
  return nextStep({ ...item, members });
}

/** Seconds to rest once `step` is finished. Null means going straight on. */
export function restAfter(item: WorkoutItem, step: Step): number | null {
  if (!step.endsRound || step.exercise.restSeconds <= 0) return null;
  return stepAfter(item, step) ? step.exercise.restSeconds : null;
}

export type FinishedSet = { exercise: WorkoutExercise; set: WorkoutSet };

const finishedAt = (set: WorkoutSet) => (set.completedAt ? Date.parse(set.completedAt) : 0);

/** Every finished set, in the order they were finished. */
function finishedSets(items: WorkoutItem[]): FinishedSet[] {
  return items
    .flatMap((i) => i.members)
    .flatMap((exercise) => exercise.sets.filter((s) => s.completed).map((set) => ({ exercise, set })))
    .toSorted((a, b) => finishedAt(a.set) - finishedAt(b.set));
}

/** The set finished last, with the rest of its round before it if it's a superset. */
export function lastRound(item: WorkoutItem): FinishedSet[] {
  const last = finishedSets([item]).at(-1);
  if (!last || last.set.isWarmup) return last ? [last] : [];
  const round = workingSets(last.exercise).indexOf(last.set);
  const others = item.members.flatMap((exercise) => {
    const set = workingSets(exercise)[round];
    return set?.completed && set !== last.set ? [{ exercise, set }] : [];
  });
  return [...others, last];
}

/** Where to continue when a workout is opened. */
export function startingItem(items: WorkoutItem[], restingId: string | null): WorkoutItem | undefined {
  const holding = (id: string | undefined) =>
    items.find((i) => i.members.some((m) => m.sessionExerciseId === id));
  const latest = holding(finishedSets(items).at(-1)?.exercise.sessionExerciseId);
  return (
    (restingId && holding(restingId)) ||
    (latest && nextStep(latest) ? latest : items.find((i) => nextStep(i) !== null)) ||
    latest ||
    items[0]
  );
}

/** The next unfinished item after the current one, starting over from the top. */
export function suggestNext(items: WorkoutItem[], currentKey: string): WorkoutItem | null {
  const current = items.findIndex((i) => i.key === currentKey);
  const inOrder = [...items.slice(current + 1), ...items.slice(0, current + 1)];
  return inOrder.find((i) => nextStep(i) !== null) ?? null;
}
