"use client";

import { Row } from "@/components/stark/group";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { exerciseName } from "@/lib/format";
import type { ExerciseProgress } from "@/lib/workout/load-progress";
import { formatMeasure, isDown, isUp, trend, type Period } from "@/lib/workout/progress";

type ProgressRowProps = { exercise: ExerciseProgress; period: Period; today: string };

/** An exercise with where you are and how much it changed. A drop isn't shown. */
export function ProgressRow({ exercise, period, today }: ProgressRowProps) {
  const { weightUnit } = useUserPreferences();
  const { measure, points } = exercise;
  const last = points.at(-1);
  const change = trend(points, period, today)?.change;
  let value = "";
  if (change !== undefined && isUp(measure, change)) value = `+${formatMeasure(measure, change, weightUnit)}`;
  else if (change !== undefined && !isDown(measure, change)) value = "Steady";
  return (
    <Row
      href={`/exercises/${exercise.id}`}
      label={exerciseName(exercise.name)}
      detail={last ? formatMeasure(measure, last.value, weightUnit) : "Done"}
      value={value}
    />
  );
}
