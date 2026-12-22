"use client";

import type { ReactNode } from "react";

import { MainButton } from "@/components/stark/main-button";
import { NumberStepper } from "@/components/stark/number-stepper";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import type { WorkoutExercise, WorkoutSet } from "@/stores/workout-store";
import { StepLayout } from "./step-layout";

/** The values of a set that a view can change. */
export type SetChanges = Partial<Pick<WorkoutSet, "weight" | "reps" | "durationSeconds" | "distance" | "incline">>;

export type StepViewProps = {
  exercise: WorkoutExercise;
  set: WorkoutSet;
  note: ReactNode;
  /** Replaces the button's usual text. */
  action?: string;
  onChange: (changes: SetChanges) => void;
  onFinish: () => void;
};

export function SetView({ exercise, set, note, action = "Finish set", onChange, onFinish }: StepViewProps) {
  const { weightUnit } = useUserPreferences();
  return (
    <StepLayout
      note={set.reps > 0 ? note : <p>Add your reps to finish the set</p>}
      button={
        <MainButton disabled={set.reps <= 0} onClick={onFinish}>
          {action}
        </MainButton>
      }
    >
      <NumberStepper
        label="weight"
        unit={weightUnit}
        value={set.weight}
        step={exercise.progressionIncrement}
        min={0}
        onChange={(weight) => onChange({ weight })}
      />
      <div className="h-[26px]" />
      <NumberStepper
        label="reps"
        unit={set.reps === 1 ? "rep" : "reps"}
        value={set.reps}
        step={1}
        min={1}
        onChange={(reps) => onChange({ reps: Math.round(reps) })}
      />
    </StepLayout>
  );
}
