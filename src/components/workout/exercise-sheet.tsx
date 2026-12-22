"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";

import { Chip } from "@/components/exercises/new-exercise-form";
import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { NumberStepper } from "@/components/stark/number-stepper";
import { ValueControl } from "@/components/stark/value-control";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { exerciseName, formatClock, formatWeight, midSentence } from "@/lib/format";
import { describeItem, describeSet } from "@/lib/workout/describe";
import { getItems, type WorkoutItem } from "@/lib/workout/items";
import { useWorkoutStore, type WorkoutExercise, type WorkoutSet } from "@/stores/workout-store";
import { Tick } from "./exercise-picker";

const REST_PRESETS = [45, 60, 90, 120, 180, 300];
const INCREMENT_PRESETS = [1.25, 2.5, 5, 10];
const ARROW = <ChevronRight aria-hidden className="size-5" />;

type ExerciseSheetActions = {
  /** Shows a set on the workout screen, to change or finish it. */
  onChooseSet: (exercise: WorkoutExercise, set: WorkoutSet) => void;
  onHistory: (exercise: WorkoutExercise) => void;
  onSwap: (exercise: WorkoutExercise) => void;
  onRemove: (exercise: WorkoutExercise) => void;
};

type ExerciseSheetProps = ExerciseSheetActions & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: WorkoutItem;
  /** The exercise to start with. The others in a superset are one tap away. */
  startWith: string;
};

export function ExerciseSheet({ open, onOpenChange, item, startWith, ...actions }: ExerciseSheetProps) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [pairing, setPairing] = useState(false);
  const find = (id: string | null) => item.members.find((m) => m.sessionExerciseId === id);
  const exercise = find(chosenId) ?? find(startWith) ?? item.members[0];

  // Starts from the beginning the next time it's opened.
  const change = (next: boolean) => {
    if (!next) {
      setChosenId(null);
      setPairing(false);
    }
    onOpenChange(next);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={change}
      title={pairing ? `Pair ${midSentence(exercise.name)} with` : exerciseName(exercise.name)}
      description={pairing ? "You do one set of each before you rest." : undefined}
      aside={
        pairing && (
          <button
            type="button"
            onClick={() => setPairing(false)}
            className="relative -my-2 rounded-lg px-1 py-2 font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            Back
          </button>
        )
      }
    >
      {pairing ? (
        <Partners exercise={exercise} onDone={() => setPairing(false)} />
      ) : (
        <ExerciseBody
          key={exercise.sessionExerciseId}
          {...actions}
          exercise={exercise}
          partners={item.members.filter((m) => m !== exercise)}
          onPartner={(e) => setChosenId(e.sessionExerciseId)}
          onPair={() => setPairing(true)}
        />
      )}
    </BottomSheet>
  );
}

/** The exercises that can join a superset: those not already in one. */
const canPair = (exercises: WorkoutExercise[], exercise: WorkoutExercise) =>
  exercises.filter((e) => e.supersetGroup === null && e.sessionExerciseId !== exercise.sessionExerciseId);

function Partners({ exercise, onDone }: { exercise: WorkoutExercise; onDone: () => void }) {
  const units = useUserPreferences();
  const { exercises, groupAsSuperset } = useWorkoutStore();
  return (
    <Group>
      {getItems(canPair(exercises, exercise)).map((item) => (
        <Row
          key={item.key}
          label={item.name}
          detail={describeItem(item, units)}
          onClick={() => {
            void groupAsSuperset([exercise.sessionExerciseId, item.key]);
            onDone();
          }}
        />
      ))}
    </Group>
  );
}

type ExerciseBodyProps = ExerciseSheetActions & {
  exercise: WorkoutExercise;
  partners: WorkoutExercise[];
  onPartner: (exercise: WorkoutExercise) => void;
  onPair: () => void;
};

function ExerciseBody({
  exercise,
  partners,
  onPartner,
  onPair,
  onChooseSet,
  onHistory,
  onSwap,
  onRemove,
}: ExerciseBodyProps) {
  const units = useUserPreferences();
  const { exercises, addSet, addWarmupSet, ungroupSuperset, setExerciseRestSeconds } = useWorkoutStore();
  const [changing, setChanging] = useState<"rest" | "increment" | null>(null);
  const id = exercise.sessionExerciseId;
  const hasWeight = exercise.trackingType === "weight_reps";
  const toggle = (what: "rest" | "increment") => setChanging(changing === what ? null : what);

  const restLengths = REST_PRESETS.includes(exercise.restSeconds)
    ? REST_PRESETS
    : [...REST_PRESETS, exercise.restSeconds].filter((s) => s > 0).toSorted((a, b) => a - b);

  return (
    <div className="flex flex-col gap-3.5">
      <Group>
        {exercise.sets.map((set) => (
          <Row
            key={set.localId}
            onClick={() => onChooseSet(exercise, set)}
            label={
              <span className="flex items-center gap-3.5">
                <span className="w-4 shrink-0 text-center text-muted-foreground">
                  <span className="sr-only">{set.isWarmup ? "Warm-up" : `Set ${set.setNumber}`}</span>
                  <span aria-hidden>{set.isWarmup ? "W" : set.setNumber}</span>
                </span>
                {describeSet(exercise.trackingType, set, units) || (
                  <span className="text-muted-foreground">Not filled in</span>
                )}
              </span>
            }
            value={set.rir !== null && !set.isWarmup ? `${set.rir} left` : undefined}
            trailing={
              <>
                {set.completed && <span className="sr-only">Done</span>}
                <Tick on={set.completed} />
              </>
            }
          />
        ))}
      </Group>

      {partners.length > 0 && (
        <Group>
          {partners.map((partner) => (
            <Row
              key={partner.sessionExerciseId}
              label={exerciseName(partner.name)}
              detail="In the same superset"
              trailing={ARROW}
              onClick={() => onPartner(partner)}
            />
          ))}
        </Group>
      )}

      <Group>
        <Row label="Add set" onClick={() => void addSet(id)} />
        {hasWeight && <Row label="Add warm-up" onClick={() => void addWarmupSet(id)} />}
      </Group>

      <Group>
        <Row
          label="Rest between sets"
          onClick={() => toggle("rest")}
          expanded={changing === "rest"}
          trailing={
            <ValueControl>{exercise.restSeconds > 0 ? formatClock(exercise.restSeconds) : "None"}</ValueControl>
          }
        />
        {changing === "rest" && (
          <div className="flex flex-wrap gap-2 px-4 pt-1 pb-4">
            {restLengths.map((seconds) => (
              <Chip
                key={seconds}
                onGroup
                selected={exercise.restSeconds === seconds}
                onClick={() => void setExerciseRestSeconds(id, seconds)}
              >
                {formatClock(seconds)}
              </Chip>
            ))}
          </div>
        )}
        {hasWeight && (
          <Row
            label="Weight goes up by"
            onClick={() => toggle("increment")}
            expanded={changing === "increment"}
            trailing={
              <ValueControl>
                {exercise.isMaxedOut
                  ? "Can't go heavier"
                  : formatWeight(exercise.progressionIncrement, units.weightUnit)}
              </ValueControl>
            }
          />
        )}
        {hasWeight && changing === "increment" && <IncrementChoices exercise={exercise} />}
        <Row label="History" trailing={ARROW} onClick={() => onHistory(exercise)} />
      </Group>

      <Group>
        {partners.length > 0 ? (
          <Row label="Split superset" onClick={() => void ungroupSuperset(id)} />
        ) : (
          canPair(exercises, exercise).length > 0 && <Row label="Make a superset" onClick={onPair} />
        )}
        <Row label="Swap exercise" onClick={() => onSwap(exercise)} />
        <Row label="Remove exercise" tone="delete" onClick={() => onRemove(exercise)} />
      </Group>
    </div>
  );
}

function IncrementChoices({ exercise }: { exercise: WorkoutExercise }) {
  const { weightUnit } = useUserPreferences();
  const { setExerciseProgressionIncrement, setExerciseMaxedOut } = useWorkoutStore();
  const id = exercise.sessionExerciseId;
  const current = exercise.progressionIncrement;
  const [other, setOther] = useState<number | null>(null);

  const choose = async (increment: number) => {
    setOther(null);
    if (exercise.isMaxedOut) await setExerciseMaxedOut(id, false);
    await setExerciseProgressionIncrement(id, increment);
  };

  const amounts = INCREMENT_PRESETS.includes(current)
    ? INCREMENT_PRESETS
    : [...INCREMENT_PRESETS, current].toSorted((a, b) => a - b);

  return (
    <div className="px-4 pt-1 pb-4">
      <div className="flex flex-wrap gap-2">
        {amounts.map((amount) => (
          <Chip
            key={amount}
            onGroup
            selected={!exercise.isMaxedOut && other === null && current === amount}
            onClick={() => void choose(amount)}
          >
            {formatWeight(amount, weightUnit)}
          </Chip>
        ))}
        <Chip
          onGroup
          selected={exercise.isMaxedOut && other === null}
          onClick={() => {
            setOther(null);
            void setExerciseMaxedOut(id, true);
          }}
        >
          Can&apos;t go heavier
        </Chip>
        <Chip onGroup selected={other !== null} onClick={() => setOther(other === null ? current : null)}>
          Other
        </Chip>
      </div>
      {other !== null && (
        <div className="mt-5">
          <NumberStepper
            size="small"
            label="amount"
            unit={weightUnit}
            value={other}
            step={0.5}
            min={0.25}
            onChange={setOther}
          />
          <MainButton tone="grey" className="mt-4 h-12 min-h-12 bg-raised text-[16px]" onClick={() => void choose(other)}>
            Use {formatWeight(other, weightUnit)}
          </MainButton>
        </div>
      )}
    </div>
  );
}
