"use client";

import { Check, X } from "lucide-react";
import { useRef, useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useWorkoutStore, type WorkoutSet } from "@/stores/workout-store";
import { useTimerStore } from "@/stores/timer-store";
import { formatSetDuration } from "@/lib/workout/next-set";

function DecimalInput({ value, onCommit, placeholder, disabled, className }: {
  value: number;
  onCommit: (v: number) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [raw, setRaw] = useState(value > 0 ? String(value) : "");
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setRaw(value > 0 ? String(value) : "");
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      placeholder={placeholder}
      value={raw}
      disabled={disabled}
      onFocus={(e) => { focused.current = true; e.target.select(); }}
      onBlur={() => {
        focused.current = false;
        const v = parseFloat(raw.replace(",", "."));
        const num = isNaN(v) ? 0 : v;
        onCommit(num);
        setRaw(num > 0 ? String(num) : "");
      }}
      onChange={(e) => {
        const next = e.target.value;
        setRaw(next);
        if (!next.endsWith(".") && !next.endsWith(",")) {
          const v = parseFloat(next.replace(",", "."));
          if (!isNaN(v)) onCommit(v);
          else if (next === "" || next === "-") onCommit(0);
        }
      }}
    />
  );
}

const RIR_CYCLE: Array<number | null> = [null, 0, 1, 2, 3, 4, 5];

type Props = {
  set: WorkoutSet;
  sessionExerciseId: string;
  previousSet: { weight: number; reps: number; rir: number | null; durationSeconds: number | null; distance: number | null; incline: number | null } | null;
  /** If the exercise is in a superset, only the last exercise should start the rest timer */
  isLastInSuperset: boolean;
  /** The last working set of an exercise should not start the rest timer */
  isLastSet: boolean;
  trackingType: 'weight_reps' | 'duration' | 'cardio';
  restSeconds: number;
  progressionIncrement: number;
  /** Pre-computed at the exercise level: true when the last previous set hit the rep target */
  weightWillProgress: boolean;
  /** Description of the set that follows this one, for the rest-timer notification */
  nextSetLabel: string | null;
};

export function SetRow({ set, sessionExerciseId, previousSet, isLastInSuperset, isLastSet, trackingType, restSeconds, progressionIncrement, weightWillProgress, nextSetLabel }: Props) {
  const { updateSet, toggleWarmup, completeSet, uncompleteSet, deleteSet } = useWorkoutStore();
  const { start: startTimer } = useTimerStore();

  const desiredRirRef = useRef<number | null>(set.rir);
  const [displayRir, setDisplayRir] = useState<number | null>(set.rir);
  const rirTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cycleRir() {
    const idx = RIR_CYCLE.indexOf(desiredRirRef.current);
    const next = RIR_CYCLE[(idx + 1) % RIR_CYCLE.length];
    desiredRirRef.current = next;
    setDisplayRir(next);
    if (rirTimerRef.current) clearTimeout(rirTimerRef.current);
    rirTimerRef.current = setTimeout(() => {
      rirTimerRef.current = null;
      updateSet(sessionExerciseId, set.localId, { rir: desiredRirRef.current });
    }, 300);
  }

  async function handleComplete() {
    if (set.completed) {
      await uncompleteSet(sessionExerciseId, set.localId);
    } else {
      if (isLastInSuperset && !isLastSet) {
        startTimer(restSeconds, sessionExerciseId, nextSetLabel ?? undefined);
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          Notification.requestPermission();
        }
      }
      const id = await completeSet(sessionExerciseId, set.localId);
      if (!id && isLastInSuperset && !isLastSet) {
        // DB write failed — roll back the timer
        const { skip } = useTimerStore.getState();
        skip();
      }
    }
  }

  async function handleDelete() {
    await deleteSet(sessionExerciseId, set.localId);
  }

  const completeDeleteButtons = (
    <div className="mx-auto flex items-center gap-0.5">
      {set.completed ? (
        <button
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground"
          onClick={handleComplete}
          title="Tap to undo"
        >
          <Check className="h-5 w-5" />
        </button>
      ) : (
        <>
          <button
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-muted-foreground/30 text-transparent transition-colors hover:border-primary hover:text-primary"
            onClick={handleComplete}
            title="Mark set complete"
          >
            <Check className="h-5 w-5" />
          </button>
          <button
            className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground/25 transition-colors hover:text-destructive"
            onClick={handleDelete}
            title="Delete set"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );

  const setNumberButton = (
    <button
      className={cn(
        "mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors",
        set.isWarmup
          ? "bg-amber-500/20 text-amber-400"
          : "bg-muted/50 text-muted-foreground hover:bg-muted"
      )}
      onClick={() =>
        !set.completed && toggleWarmup(sessionExerciseId, set.localId)
      }
      title={set.isWarmup ? "Warm-up set (tap to toggle)" : "Working set (tap to toggle warm-up)"}
    >
      {set.isWarmup ? "W" : set.setNumber}
    </button>
  );

  if (trackingType === 'cardio') {
    return (
      <div
        className={cn(
          "grid grid-cols-[36px_1fr_1fr_1fr_52px] items-center gap-1 px-3 py-2 transition-colors",
          set.isWarmup && "opacity-60",
          set.completed && "bg-primary/5"
        )}
      >
        {setNumberButton}

        {/* Duration input (seconds) */}
        <input
          type="text"
          inputMode="numeric"
          className="w-full rounded-md bg-muted/50 px-2 py-2.5 text-center text-base font-medium focus:bg-muted focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-default"
          placeholder={previousSet?.durationSeconds ? formatSetDuration(previousSet.durationSeconds) : "sec"}
          value={set.durationSeconds != null && set.durationSeconds > 0 ? set.durationSeconds : ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = parseInt(e.target.value);
            updateSet(sessionExerciseId, set.localId, { durationSeconds: isNaN(v) ? null : v });
          }}
          disabled={set.completed}
        />

        {/* Distance input */}
        <DecimalInput
          className="w-full rounded-md bg-muted/50 px-2 py-2.5 text-center text-base font-medium focus:bg-muted focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-default"
          placeholder={previousSet?.distance ? String(previousSet.distance) : "dist"}
          value={set.distance ?? 0}
          onCommit={(v) => updateSet(sessionExerciseId, set.localId, { distance: v === 0 ? null : v })}
          disabled={set.completed}
        />

        {/* Incline input */}
        <DecimalInput
          className="w-full rounded-md bg-muted/50 px-2 py-2.5 text-center text-base font-medium focus:bg-muted focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-default"
          placeholder={previousSet?.incline ? `${previousSet.incline}%` : "incl%"}
          value={set.incline ?? 0}
          onCommit={(v) => updateSet(sessionExerciseId, set.localId, { incline: v === 0 ? null : v })}
          disabled={set.completed}
        />

        {completeDeleteButtons}
      </div>
    );
  }

  if (trackingType === 'duration') {
    return (
      <div
        className={cn(
          "grid grid-cols-[36px_1fr_52px] items-center gap-1 px-3 py-2 transition-colors",
          set.isWarmup && "opacity-60",
          set.completed && "bg-primary/5"
        )}
      >
        {setNumberButton}

        {/* Duration input (seconds) */}
        <input
          type="text"
          inputMode="numeric"
          className="w-full rounded-md bg-muted/50 px-2 py-2.5 text-center text-base font-medium focus:bg-muted focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-default"
          placeholder={
            previousSet?.durationSeconds
              ? formatSetDuration(previousSet.durationSeconds)
              : "sec"
          }
          value={set.durationSeconds != null && set.durationSeconds > 0 ? set.durationSeconds : ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = parseInt(e.target.value);
            updateSet(sessionExerciseId, set.localId, { durationSeconds: isNaN(v) ? null : v });
          }}
          disabled={set.completed}
        />

        {completeDeleteButtons}
      </div>
    );
  }

  const weightProgression = !set.isWarmup && !set.completed && weightWillProgress;
  const repProgression = !set.isWarmup && !set.completed && !weightWillProgress
    && previousSet != null && previousSet.reps > 0;

  return (
    <div
      className={cn(
        "grid grid-cols-[36px_1fr_60px_52px_52px] items-center gap-1 px-3 py-2 transition-colors",
        set.isWarmup && "opacity-60",
        set.completed && "bg-primary/5"
      )}
    >
      {setNumberButton}

      {/* Weight */}
      <div className="relative">
        <DecimalInput
          className="w-full rounded-md bg-muted/50 px-2 py-2.5 text-center text-base font-medium focus:bg-muted focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-default"
          placeholder={previousSet ? String(previousSet.weight) : "0"}
          value={set.weight}
          onCommit={(v) => updateSet(sessionExerciseId, set.localId, { weight: v })}
          disabled={set.completed}
        />
        {weightProgression && (
          <span className="pointer-events-none absolute right-1 top-0.5 text-[10px] font-bold leading-none text-green-400">+{progressionIncrement}</span>
        )}
      </div>

      {/* Reps */}
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          className="w-full rounded-md bg-muted/50 px-2 py-2.5 text-center text-base font-medium focus:bg-muted focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-default"
          placeholder={previousSet ? String(previousSet.reps) : "0"}
          value={set.reps > 0 ? set.reps : ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = parseInt(e.target.value);
            updateSet(sessionExerciseId, set.localId, { reps: isNaN(v) ? 0 : v });
          }}
          disabled={set.completed}
        />
        {repProgression && (
          <span className="pointer-events-none absolute right-1 top-0.5 text-[10px] font-bold leading-none text-blue-400">↑</span>
        )}
      </div>

      {/* RIR tap-to-cycle */}
      <button
        className={cn(
          "mx-auto flex w-full items-center justify-center rounded-md bg-muted/50 px-2 py-2.5 text-base font-medium transition-colors hover:bg-muted disabled:cursor-default",
          set.isWarmup && "invisible"
        )}
        onClick={cycleRir}
        disabled={set.isWarmup}
        title="Reps In Reserve — tap to cycle"
      >
        {displayRir === null ? "—" : String(displayRir)}
      </button>

      {completeDeleteButtons}
    </div>
  );
}
