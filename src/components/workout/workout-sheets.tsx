"use client";

import { useState } from "react";
import { toast } from "sonner";

import { RecentWorkouts } from "@/components/exercises/recent-workouts";
import { BottomSheet } from "@/components/stark/bottom-sheet";
import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { exerciseName, midSentence } from "@/lib/format";
import { nextStep, type WorkoutItem } from "@/lib/workout/items";
import { useWorkoutStore, type WorkoutExercise, type WorkoutSet } from "@/stores/workout-store";
import { EndWorkoutSheet } from "./end-workout-sheet";
import { ExerciseListSheet } from "./exercise-list-sheet";
import { ExercisePicker } from "./exercise-picker";
import { ExerciseSheet } from "./exercise-sheet";

/** Which sheet is open on top of the workout. */
export type OpenSheet = "list" | "exercise" | "end" | null;
/** What a row in one of those sheets leads to. */
type Follow = "add" | "swap" | "swap-confirm" | "remove" | "history" | "discard" | null;

type WorkoutSheetsProps = {
  sheet: OpenSheet;
  onSheet: (sheet: OpenSheet) => void;
  items: WorkoutItem[];
  item: WorkoutItem;
  rest: { key: string; remaining: number } | null;
  ending: boolean;
  onGo: (item: WorkoutItem) => void;
  onChooseSet: (exercise: WorkoutExercise, set: WorkoutSet) => void;
  onEnd: () => void;
  onDiscard: () => Promise<void>;
};

/** "The 2 sets you've finished for it will be deleted." Null when there are none. */
function lostSets({ sets }: WorkoutExercise) {
  const done = sets.filter((s) => s.completed).length;
  if (done === 0) return null;
  return `The ${done === 1 ? "set" : `${done} sets`} you've finished for it will be deleted.`;
}

export function WorkoutSheets({
  sheet,
  onSheet,
  items,
  item,
  rest,
  ending,
  onGo,
  onChooseSet,
  onEnd,
  onDiscard,
}: WorkoutSheetsProps) {
  const { defaultRestSeconds } = useUserPreferences();
  const { addExercises, swapExercise, removeExercise } = useWorkoutStore();
  const [follow, setFollow] = useState<Follow>(null);
  /** Kept after closing, so the text doesn't change while the sheet slides away. */
  const [subject, setSubject] = useState<WorkoutExercise>(item.members[0]);

  const open = (next: Follow, exercise?: WorkoutExercise) => {
    if (exercise) setSubject(exercise);
    onSheet(null);
    setFollow(next);
  };
  const toggle = (which: NonNullable<Follow>) => ({
    open: follow === which,
    onOpenChange: (isOpen: boolean) => setFollow((now) => (isOpen ? which : now === which ? null : now)),
  });
  const toggleSheet = (which: NonNullable<OpenSheet>) => ({
    open: sheet === which,
    onOpenChange: (isOpen: boolean) => onSheet(isOpen ? which : null),
  });

  const lost = lostSets(subject);
  const name = midSentence(subject.name);

  return (
    <>
      <ExerciseListSheet
        {...toggleSheet("list")}
        items={items}
        currentKey={item.key}
        rest={rest}
        onGo={(target) => {
          onSheet(null);
          onGo(target);
        }}
        onAdd={() => open("add")}
        onEnd={() => onSheet("end")}
      />
      <ExerciseSheet
        {...toggleSheet("exercise")}
        item={item}
        startWith={nextStep(item)?.exercise.sessionExerciseId ?? item.key}
        onChooseSet={(exercise, set) => {
          onSheet(null);
          onChooseSet(exercise, set);
        }}
        onHistory={(exercise) => open("history", exercise)}
        onSwap={(exercise) => open(lostSets(exercise) ? "swap-confirm" : "swap", exercise)}
        onRemove={(exercise) => open("remove", exercise)}
      />
      <EndWorkoutSheet
        {...toggleSheet("end")}
        pending={ending}
        onEnd={onEnd}
        onDiscard={() => open("discard")}
      />

      <ExercisePicker
        {...toggle("add")}
        inWorkout={items.flatMap((i) => i.members).map((m) => m.exerciseId)}
        onPick={async (picked) => {
          await addExercises(picked, defaultRestSeconds);
          toast(picked.length === 1 ? `Added ${midSentence(picked[0].name)}` : `Added ${picked.length} exercises`);
        }}
      />
      <ExercisePicker
        {...toggle("swap")}
        inWorkout={items.flatMap((i) => i.members).map((m) => m.exerciseId)}
        swapping={{ id: subject.exerciseId, name: subject.name, muscleGroup: subject.muscleGroup }}
        onPick={([picked]) => swapExercise(subject.sessionExerciseId, picked, subject.restSeconds)}
      />
      <ConfirmSheet
        {...toggle("swap-confirm")}
        title={`Swap ${name}?`}
        description={lost}
        keepLabel="Keep exercise"
        deleteLabel="Swap exercise"
        onConfirm={async () => setFollow("swap")}
      />
      <ConfirmSheet
        {...toggle("remove")}
        title={`Remove ${name}?`}
        description={lost ?? "You haven't finished any sets for it yet."}
        keepLabel="Keep exercise"
        deleteLabel="Remove exercise"
        onConfirm={() => removeExercise(subject.sessionExerciseId)}
      />
      <ConfirmSheet
        {...toggle("discard")}
        title="Discard workout?"
        description="Every set you've finished will be deleted. You can't undo this."
        keepLabel="Keep workout"
        deleteLabel="Discard workout"
        onConfirm={onDiscard}
      />
      <BottomSheet {...toggle("history")} title={exerciseName(subject.name)} description="Your recent workouts">
        <RecentWorkouts exerciseId={subject.exerciseId} />
      </BottomSheet>
    </>
  );
}
