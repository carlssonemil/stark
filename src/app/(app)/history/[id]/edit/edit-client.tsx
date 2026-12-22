"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { Group, Row } from "@/components/stark/group";
import { useLeaveGuard } from "@/components/stark/leave-guard";
import { MainButton } from "@/components/stark/main-button";
import { PageColumn } from "@/components/stark/page-columns";
import { ExercisePicker } from "@/components/workout/exercise-picker";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { fromLocalInput, toLocalInput } from "@/lib/dates";
import { createClient } from "@/lib/db/client";
import type { PickedExercise } from "@/lib/exercise-order";
import { exerciseName, formatClock, midSentence, parseClock } from "@/lib/format";
import { cn, metersToUnit, unitToMeters, uuid } from "@/lib/utils";
import type { Units } from "@/lib/workout/describe";
import { workoutSeconds, type FinishedSetDetail, type WorkoutDetail, type WorkoutDetailExercise } from "@/lib/workout/fetch-workout";
import { saveWorkout } from "@/lib/workout/save-workout";
import type { TrackingType } from "@/stores/workout-store";

type FieldName = "weight" | "reps" | "time" | "distance" | "incline";
type DraftSet = { id: string; isWarmup: boolean } & Record<FieldName, string>;
type DraftExercise = Pick<WorkoutDetailExercise, "id" | "exerciseId" | "name" | "trackingType"> & {
  sets: DraftSet[];
  picked?: PickedExercise;
};
type Draft = { started: string; minutes: string; exercises: DraftExercise[] };

const FIELDS: Record<TrackingType, FieldName[]> = {
  weight_reps: ["weight", "reps"],
  duration: ["time"],
  cardio: ["time", "distance", "incline"],
};
const EMPTY = { weight: "", reps: "", time: "", distance: "", incline: "" };

const numberText = (n: number | null) => (n ? `${Math.round(n * 100) / 100}` : "");
/** NaN when it isn't a number. Empty is 0. */
const readNumber = (text: string) => Number(text.trim().replace(",", "."));

const draftSet = (s: FinishedSetDetail, { distanceUnit }: Units): DraftSet => ({
  id: s.id,
  isWarmup: s.isWarmup,
  weight: numberText(s.weight),
  reps: numberText(s.reps),
  time: s.durationSeconds ? formatClock(s.durationSeconds) : "",
  distance: numberText(s.distance && metersToUnit(s.distance, distanceUnit)),
  incline: numberText(s.incline),
});

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function invalidFields(type: TrackingType, set: DraftSet): FieldName[] {
  const time = set.time ? parseClock(set.time, type === "cardio" ? "minutes" : "seconds") : 0;
  const bad = FIELDS[type].filter((f) => f !== "time" && !(readNumber(set[f]) >= 0));
  if (type === "weight_reps") return Number.isInteger(readNumber(set.reps)) && readNumber(set.reps) > 0 ? bad : [...bad, "reps"];
  const enough = time > 0 || (type === "cardio" && time === 0 && readNumber(set.distance) > 0);
  return enough ? bad : [...bad, "time"];
}

function readSet(type: TrackingType, set: DraftSet, old: FinishedSetDetail | undefined, units: Units): FinishedSetDetail {
  const time = set.time ? parseClock(set.time, type === "cardio" ? "minutes" : "seconds") : 0;
  const distance = readNumber(set.distance);
  // The fields show rounded numbers, so what wasn't changed comes from the old set.
  const shown = old && draftSet(old, units);
  const kept = (field: FieldName) => shown?.[field] === set[field];
  return {
    id: set.id,
    setNumber: 0,
    isWarmup: set.isWarmup,
    rir: old?.rir ?? null,
    weight: old && kept("weight") ? old.weight : readNumber(set.weight),
    reps: old && kept("reps") ? old.reps : readNumber(set.reps),
    durationSeconds: old && kept("time") ? old.durationSeconds : time || null,
    distance: old && kept("distance") ? old.distance : distance > 0 ? unitToMeters(distance, units.distanceUnit) : null,
    incline: old && kept("incline") ? old.incline : readNumber(set.incline) || null,
  };
}

type EditClientProps = {
  workout: WorkoutDetail;
  timeZone: string;
  /** What a date and time field shows right now. */
  now: string;
};

export function EditClient({ workout, timeZone, now }: EditClientProps) {
  const units = useUserPreferences();
  const [initial] = useState((): Draft => ({
    started: toLocalInput(workout.startedAt, timeZone),
    minutes: `${Math.round(workoutSeconds(workout) / 60)}`,
    exercises: workout.exercises.map(({ id, exerciseId, name, trackingType, sets }) => ({
      id, exerciseId, name, trackingType, sets: sets.map((s) => draftSet(s, units)),
    })),
  }));
  const [draft, setDraft] = useState(initial);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState<DraftExercise | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "failed" | "checked">("idle");
  const page = `/history/${workout.id}`;
  const { sheet, leave, goNow } = useLeaveGuard(!same(draft, initial), page);

  const oldSets = new Map(workout.exercises.flatMap((e) => e.sets).map((s) => [s.id, s]));
  const initialSets = new Map(initial.exercises.flatMap((e) => e.sets).map((s) => [s.id, s]));
  const badIn = (type: TrackingType, set: DraftSet) =>
    // Older workouts can have sets this form wouldn't accept. Those can stay as they are.
    same(set, initialSets.get(set.id)) ? [] : invalidFields(type, set);
  const start = fromLocalInput(draft.started, timeZone);
  const badStart = draft.started !== initial.started && (!start || draft.started > now);
  const minutes = readNumber(draft.minutes);
  const badMinutes = draft.minutes !== initial.minutes && !(Number.isInteger(minutes) && minutes > 0 && minutes <= 24 * 60);

  const setCount = draft.exercises.reduce((sum, e) => sum + e.sets.length, 0);
  const bad = badStart || badMinutes || draft.exercises.some((e) => e.sets.some((s) => badIn(e.trackingType, s).length > 0));
  const problem =
    state === "failed"
      ? "Couldn't save your changes. Check your connection and try again."
      : state !== "checked"
        ? null
        : setCount === 0
          ? "A workout needs at least one set. You can also delete it."
          : bad
            ? "Check the marked fields."
            : null;
  const marked = state === "checked";

  const updateSets = (id: string, change: (sets: DraftSet[]) => DraftSet[]) =>
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, sets: change(e.sets) } : e)) }));

  const save = async () => {
    if (setCount === 0 || bad) return setState("checked");
    setState("saving");
    const startedAt = draft.started === initial.started || !start ? workout.startedAt : start.toISOString();
    const seconds = draft.minutes === initial.minutes ? workoutSeconds(workout) : minutes * 60;
    const old = new Map(workout.exercises.map((e) => [e.id, e]));
    const lastOrder = Math.max(-1, ...workout.exercises.map((e) => e.order));
    let added = 0;
    const exercises = draft.exercises.map((e): WorkoutDetailExercise => {
      const sets = e.sets.map((s) => readSet(e.trackingType, s, oldSets.get(s.id), units));
      const before = old.get(e.id);
      if (before) return { ...before, sets };
      return {
        id: e.id, exerciseId: e.exerciseId, name: e.name, trackingType: e.trackingType,
        muscleGroup: e.picked?.muscle_group ?? "", equipment: e.picked?.equipment ?? "",
        order: lastOrder + ++added, supersetGroup: null, planned: sets.length, sets,
      };
    });
    const endedAt = new Date(Date.parse(startedAt) + seconds * 1000).toISOString();
    try {
      const user = await getCurrentUser();
      if (!user) throw new Error("Can't save a workout without a login");
      await saveWorkout(workout, { ...workout, startedAt, endedAt, exercises }, user.id, createClient());
      goNow(page);
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="list-page flex flex-1 flex-col bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] lg:pt-7">
      <PageColumn width={640} className="flex flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-1">
          <h1 className="text-[32px] font-semibold tracking-[-0.045em] leading-[1.12]">Edit workout</h1>
          <button
            type="button"
            onClick={() => leave(page)}
            className="-mr-2 h-11 rounded-lg px-2 font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            Cancel
          </button>
        </header>

        <Group className="mt-4">
          <Row
            label={<label htmlFor="started">Started</label>}
            trailing={
              <input
                id="started"
                type="datetime-local"
                max={now}
                value={draft.started}
                aria-invalid={marked && badStart}
                onChange={(e) => setDraft({ ...draft, started: e.target.value })}
                className={cn(INPUT, "min-w-0 px-3")}
              />
            }
          />
          <Row
            label={<label htmlFor="minutes">Minutes</label>}
            trailing={
              <input
                id="minutes"
                inputMode="numeric"
                autoComplete="off"
                value={draft.minutes}
                aria-invalid={marked && badMinutes}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setDraft({ ...draft, minutes: e.target.value })}
                className={cn(INPUT, "w-[66px] text-center")}
              />
            }
          />
        </Group>

        {draft.exercises.map((exercise) => (
          <ExerciseFields
            key={exercise.id}
            exercise={exercise}
            units={units}
            badIn={(set) => (marked ? badIn(exercise.trackingType, set) : [])}
            onChange={(change) => updateSets(exercise.id, change)}
            onRemove={() => setRemoving(exercise)}
          />
        ))}

        <Group className="mt-[22px]">
          <Row
            label={<span className="font-medium">Add exercise</span>}
            onClick={() => setPicking(true)}
            trailing={<Plus aria-hidden className="size-5" />}
          />
        </Group>

        <div className="flex-1" />
        <div className="sticky bottom-0 -mx-4 bg-background px-4 pt-3 pb-[calc(22px+env(safe-area-inset-bottom))]">
          {problem && (
            <p role="alert" className="px-1 pb-3 text-destructive">
              {problem}
            </p>
          )}
          <MainButton pending={state === "saving"} onClick={save}>
            Save changes
          </MainButton>
        </div>
      </PageColumn>

      <ExercisePicker
        open={picking}
        onOpenChange={setPicking}
        inWorkout={draft.exercises.map((e) => e.exerciseId)}
        onPick={async (picked) =>
          setDraft((d) => ({
            ...d,
            exercises: [
              ...d.exercises,
              ...picked.map((p) => ({
                id: uuid(), exerciseId: p.id, name: p.name, trackingType: p.tracking_type as TrackingType, picked: p,
                sets: [{ id: uuid(), isWarmup: false, ...EMPTY }],
              })),
            ],
          }))
        }
      />
      <ConfirmSheet
        open={removing !== null}
        onOpenChange={() => setRemoving(null)}
        title={`Remove ${removing ? midSentence(removing.name) : "exercise"}?`}
        description="Its sets are deleted when you save your changes."
        keepLabel="Keep exercise"
        deleteLabel="Remove exercise"
        onConfirm={async () => setDraft((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== removing?.id) }))}
      />
      {sheet}
    </div>
  );
}

const INPUT =
  "h-11 rounded-[12px] bg-raised text-[16px] font-semibold text-foreground outline-none placeholder:font-medium placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-inset aria-invalid:ring-2 aria-invalid:ring-destructive aria-invalid:ring-inset";
const SMALL_BUTTON =
  "h-11 rounded-lg px-1 outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring";

type ExerciseFieldsProps = {
  exercise: DraftExercise;
  units: Units;
  badIn: (set: DraftSet) => FieldName[];
  onChange: (change: (sets: DraftSet[]) => DraftSet[]) => void;
  onRemove: () => void;
};

function ExerciseFields({ exercise, units, badIn, onChange, onRemove }: ExerciseFieldsProps) {
  const name = exerciseName(exercise.name);
  const lower = midSentence(exercise.name);
  const fields = FIELDS[exercise.trackingType];
  const unitOf: Record<FieldName, string> = {
    weight: units.weightUnit, reps: "reps", time: "time", distance: units.distanceUnit, incline: "%",
  };
  /** "set 2" or "warm-up 1". */
  const placeOf = (set: DraftSet) => {
    const place = exercise.sets.filter((s) => s.isWarmup === set.isWarmup).indexOf(set) + 1;
    return `${set.isWarmup ? "warm-up" : "set"} ${place}`;
  };
  const add = () =>
    onChange((sets) => [...sets, { ...EMPTY, ...sets.at(-1), isWarmup: false, id: uuid() }]);

  return (
    <section aria-label={name}>
      <h2 className="mx-1 mt-7 mb-2.5 text-[17px] font-semibold tracking-[-0.02em]">{name}</h2>
      <Group className="px-4 pt-2.5">
        {exercise.sets.map((set) => {
          const bad = badIn(set);
          return (
            <div key={set.id} className={cn("flex items-center py-1 text-muted-foreground", fields.length < 3 ? "gap-2" : "gap-1.5")}>
              <span aria-hidden className="w-4 shrink-0">
                {set.isWarmup ? "W" : placeOf(set).split(" ")[1]}
              </span>
              {fields.map((field) => (
                <span key={field} className={cn("flex min-w-0 items-center", fields.length < 3 ? "gap-1.5" : "gap-1")}>
                  <input
                    inputMode={field === "reps" ? "numeric" : "decimal"}
                    autoComplete="off"
                    enterKeyHint="done"
                    aria-label={`${name}, ${placeOf(set)}, ${unitOf[field]}`}
                    aria-invalid={bad.includes(field)}
                    placeholder={field === "time" ? "0:00" : "0"}
                    value={set[field]}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    onChange={(e) =>
                      onChange((sets) => sets.map((s) => (s.id === set.id ? { ...s, [field]: e.target.value } : s)))
                    }
                    className={cn(
                      INPUT,
                      "text-center",
                      fields.length < 3 ? "w-[66px] min-w-[52px]" : field === "time" ? "w-[74px] min-w-0" : "w-[52px] min-w-[38px]",
                    )}
                  />
                  {field !== "time" && unitOf[field]}
                </span>
              ))}
              <button
                type="button"
                aria-label={`Remove ${placeOf(set)} of ${lower}`}
                onClick={() => onChange((sets) => sets.filter((s) => s.id !== set.id))}
                className="relative ml-auto grid size-[38px] shrink-0 place-items-center rounded-full bg-raised text-foreground outline-none after:absolute after:-inset-1 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Minus aria-hidden className="size-5" />
              </button>
            </div>
          );
        })}
        <div className="flex min-h-[52px] items-center justify-between">
          <button type="button" aria-label={`Add set to ${lower}`} onClick={add} className={cn(SMALL_BUTTON, "font-medium")}>
            Add set
          </button>
          <button type="button" aria-label={`Remove exercise ${lower}`} onClick={onRemove} className={cn(SMALL_BUTTON, "text-destructive")}>
            Remove exercise
          </button>
        </div>
      </Group>
    </section>
  );
}
