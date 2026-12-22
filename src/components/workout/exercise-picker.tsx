"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Search } from "lucide-react";

import { Chip, NewExerciseForm } from "@/components/exercises/new-exercise-form";
import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { createClient } from "@/lib/db/client";
import { orderExercises, type ExerciseCounts, type PickedExercise } from "@/lib/exercise-order";
import { exerciseName, labelOf, midSentence } from "@/lib/format";
import { cn } from "@/lib/utils";

type ExercisePickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ids of exercises that are already there. They can be picked again. */
  inWorkout: string[];
  /** Set to replace this exercise with one tap, instead of adding several. */
  swapping?: { id: string; name: string; muscleGroup: string };
  /** A title of its own, for choosing one exercise with one tap. */
  single?: string;
  /** The picker closes once this resolves. If it rejects, the selection stays. */
  onPick: (exercises: PickedExercise[]) => Promise<void>;
};

const TEXT_BUTTON =
  "relative -my-3 min-h-11 rounded-lg px-1font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function ExercisePicker({ open, onOpenChange, inWorkout, swapping, single, onPick }: ExercisePickerProps) {
  /** The name to start with while creating an exercise. */
  const [newName, setNewName] = useState<string | null>(null);

  const change = (next: boolean) => {
    setNewName(null);
    onOpenChange(next);
  };

  return (
    <BottomSheet
      full
      open={open}
      onOpenChange={change}
      title={
        newName !== null
          ? "New exercise"
          : (single ?? (swapping ? `Swap ${midSentence(swapping.name)}` : "Add exercises"))
      }
      aside={
        newName !== null ? (
          <button type="button" className={TEXT_BUTTON} onClick={() => setNewName(null)}>
            Back
          </button>
        ) : (
          <button type="button" className={TEXT_BUTTON} onClick={() => change(false)}>
            Cancel
          </button>
        )
      }
    >
      <PickerBody
        inWorkout={inWorkout}
        swapping={swapping}
        oneTap={swapping !== undefined || single !== undefined}
        newName={newName}
        onNewName={setNewName}
        onPick={async (exercises) => {
          await onPick(exercises);
          change(false);
        }}
      />
    </BottomSheet>
  );
}

type PickerBodyProps = Pick<ExercisePickerProps, "inWorkout" | "swapping" | "onPick"> & {
  oneTap: boolean;
  newName: string | null;
  onNewName: (name: string | null) => void;
};

async function loadExercises() {
  const db = createClient();
  const [{ data: exercises }, { data: rows }] = await Promise.all([
    db.from("exercises").select("id, name, muscle_group, equipment, tracking_type").order("name").throwOnError(),
    db.rpc("get_exercise_session_counts").throwOnError(),
  ]);
  const counts: ExerciseCounts = Object.fromEntries(
    (rows as { exercise_id: string; session_count: number }[]).map((r) => [r.exercise_id, r.session_count]),
  );
  return { exercises: exercises as PickedExercise[], counts };
}

/** Only exists while the sheet is open, so it starts fresh every time. */
function PickerBody({ inWorkout, swapping, oneTap, newName, onNewName, onPick }: PickerBodyProps) {
  const [exercises, setExercises] = useState<PickedExercise[] | null>(null);
  const [counts, setCounts] = useState<ExerciseCounts>({});
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<string | null>(null);
  const [picked, setPicked] = useState<PickedExercise[]>([]);
  /** The ids being added right now. */
  const [adding, setAdding] = useState<string[]>([]);
  const [addFailed, setAddFailed] = useState(false);

  useEffect(() => {
    let current = true;
    loadExercises().then(
      (loaded) => {
        if (!current) return;
        setExercises(loaded.exercises);
        setCounts(loaded.counts);
      },
      () => current && setLoadFailed(true),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  const pick = async (chosen: PickedExercise[]) => {
    if (adding.length > 0) return;
    setAdding(chosen.map((e) => e.id));
    setAddFailed(false);
    try {
      await onPick(chosen);
    } catch {
      setAddFailed(true);
      setAdding([]);
    }
  };

  const tap = (exercise: PickedExercise) => {
    if (oneTap) return void pick([exercise]);
    setPicked((now) =>
      now.some((e) => e.id === exercise.id) ? now.filter((e) => e.id !== exercise.id) : [...now, exercise],
    );
  };

  if (newName !== null)
    return (
      <NewExerciseForm
        initialName={newName}
        onSaved={(exercise) => {
          setExercises((now) => [...(now ?? []), exercise]);
          setQuery("");
          setMuscle(null);
          onNewName(null);
          tap(exercise);
        }}
      />
    );

  if (loadFailed)
    return (
      <div className="px-1 pt-3">
        <p className="mb-4 text-muted-foreground">Couldn&apos;t load the exercises. Check your connection.</p>
        <MainButton
          tone="grey"
          onClick={() => {
            setLoadFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </MainButton>
      </div>
    );

  const muscles = [...new Set(exercises?.map((e) => e.muscle_group))].sort();
  const searching = query.trim() !== "";
  const shown = orderExercises(
    (exercises ?? []).filter((e) => e.id !== swapping?.id && (muscle === null || e.muscle_group === muscle)),
    counts,
    { query, muscle: swapping?.muscleGroup },
  );
  const byName = (a: PickedExercise, b: PickedExercise) => a.name.localeCompare(b.name);

  let sections: { title?: string; list: PickedExercise[] }[];
  if (searching) {
    sections = [{ list: shown }];
  } else if (swapping && muscle === null) {
    const same = shown.filter((e) => e.muscle_group === swapping.muscleGroup);
    sections = [
      { title: `Also trains ${swapping.muscleGroup.replace(/_/g, " ")}`, list: same },
      { title: "Everything else", list: shown.filter((e) => !same.includes(e)).sort(byName) },
    ];
  } else {
    const top = shown.filter((e) => counts[e.id]).slice(0, muscle === null ? 6 : 3);
    sections = [
      { title: "You do these most", list: top },
      { title: "All exercises", list: shown.filter((e) => !top.includes(e)).sort(byName) },
    ];
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="flex h-12 shrink-0 items-center gap-2.5 rounded-[16px] bg-card px-3.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset">
        <Search aria-hidden className="size-5 shrink-0" />
        <input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          placeholder="Search exercises"
          aria-label="Search exercises"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      <div className="no-scrollbar -mx-4 flex shrink-0 gap-[7px] overflow-x-auto px-4 pt-3 pb-1 lg:flex-wrap">
        <Chip selected={muscle === null} onClick={() => setMuscle(null)}>
          All
        </Chip>
        {muscles.map((m) => (
          <Chip key={m} selected={m === muscle} onClick={() => setMuscle(m)}>
            {labelOf(m)}
          </Chip>
        ))}
      </div>

      <div
        // A new search or filter starts from the top again
        key={`${muscle} ${query}`}
        className="no-scrollbar -mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(22px+env(safe-area-inset-bottom))]"
      >
        {exercises === null ? (
          <Loader2 aria-label="Loading exercises" className="mx-auto mt-16 size-6 animate-spin text-muted-foreground" />
        ) : shown.length === 0 ? (
          <div className="px-1 pt-5">
            <p className="text-[19px] font-semibold tracking-[-0.02em]">
              {searching ? `No exercise matches “${query.trim()}”` : "No exercises here yet"}
            </p>
            <p className="mt-1 mb-4 text-muted-foreground">
              {muscle === null
                ? "Create it and it’s yours to use from now on."
                : `You’re only looking at ${muscle.replace(/_/g, " ")}.`}
            </p>
            <MainButton tone="grey" onClick={() => onNewName(query.trim())}>
              Create exercise
            </MainButton>
          </div>
        ) : (
          <>
            {sections.map(
              ({ title, list }) =>
                list.length > 0 && (
                  <section key={title ?? "results"} className="mb-5">
                    {title && <h2 className="mx-1 mb-2 text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>}
                    <Group>
                      {list.map((exercise) => {
                        const selected = picked.some((e) => e.id === exercise.id);
                        const detail = `${labelOf(exercise.muscle_group)}, ${exercise.equipment.replace(/_/g, " ")}`;
                        return (
                          <Row
                            key={exercise.id}
                            label={exerciseName(exercise.name)}
                            detail={!oneTap && inWorkout.includes(exercise.id) ? `${detail}, already added` : detail}
                            pressed={oneTap ? undefined : selected}
                            disabled={oneTap && adding.length > 0}
                            onClick={() => tap(exercise)}
                            trailing={
                              oneTap ? (
                                adding.includes(exercise.id) && <Loader2 aria-hidden className="size-5 animate-spin" />
                              ) : (
                                <Tick on={selected} />
                              )
                            }
                          />
                        );
                      })}
                    </Group>
                  </section>
                ),
            )}
            <Group>
              <Row
                label={<span className="font-medium">Create new exercise</span>}
                onClick={() => onNewName(query.trim())}
                trailing={<Plus aria-hidden className="size-5" />}
              />
            </Group>
          </>
        )}
      </div>

      {(picked.length > 0 || addFailed) && (
        <div className="pt-3 pb-[calc(22px+env(safe-area-inset-bottom))]">
          {addFailed && (
            <p role="alert" className="px-1 pb-3 text-destructive">
              That didn&apos;t work. Check your connection and try again.
            </p>
          )}
          {picked.length > 0 && (
            <MainButton pending={adding.length > 0} onClick={() => pick(picked)}>
              {picked.length === 1 ? "Add 1 exercise" : `Add ${picked.length} exercises`}
            </MainButton>
          )}
        </div>
      )}
    </div>
  );
}

/** The round tick at the end of a row. */
export function Tick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[26px] shrink-0 place-items-center rounded-full",
        on ? "bg-primary text-primary-foreground" : "ring-2 ring-raised ring-inset",
      )}
    >
      {on && <Check className="size-[15px]" strokeWidth={3.2} />}
    </span>
  );
}
