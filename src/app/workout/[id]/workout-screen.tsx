"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

import { MainButton } from "@/components/stark/main-button";
import { CardioView } from "@/components/workout/cardio-view";
import { ExercisePicker } from "@/components/workout/exercise-picker";
import { RestView } from "@/components/workout/rest-view";
import { SetLine } from "@/components/workout/set-line";
import { SetView, type SetChanges } from "@/components/workout/set-view";
import { StepNote } from "@/components/workout/step-note";
import { TimedView } from "@/components/workout/timed-view";
import { useDoubleTapGuard } from "@/components/workout/use-double-tap-guard";
import { useRestClock } from "@/components/workout/use-rest-clock";
import { WhatsFree } from "@/components/workout/whats-free";
import { Elapsed, WorkoutHeader } from "@/components/workout/workout-header";
import { WorkoutSkeleton } from "@/components/workout/workout-skeleton";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { exerciseName, midSentence } from "@/lib/format";
import { subscribeToPush } from "@/lib/push-subscription";
import { cn } from "@/lib/utils";
import { describeSet } from "@/lib/workout/describe";
import {
  getItems,
  lastRound,
  nextStep,
  restAfter,
  startingItem,
  stepAfter,
  type FinishedSet,
  type Step,
  type WorkoutItem,
} from "@/lib/workout/items";
import { useTimerStore } from "@/stores/timer-store";
import { useWorkoutStore } from "@/stores/workout-store";

/** Which sheet is open on top of the workout. */
type OpenSheet = "list" | "exercise" | "end" | null;

const BIG_TITLE = "text-[min(46px,13vw)] leading-[1.05] font-semibold tracking-[-0.05em]";

export function WorkoutScreen({ sessionId }: { sessionId: string }) {
  const loadedId = useWorkoutStore((s) => s.sessionId);
  const hasExercises = useWorkoutStore((s) => s.exercises.length > 0);
  const { progressionRepTarget } = useUserPreferences();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(1);

  // Doesn't look at `loadedId`: ending a workout empties the store too, and then there's nothing to load.
  useEffect(() => {
    if (useWorkoutStore.getState().sessionId === sessionId) return;
    useWorkoutStore.getState().loadSession(sessionId, progressionRepTarget).catch(() => setFailed(true));
  }, [sessionId, progressionRepTarget, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt(attempt + 1);
  };

  if (loadedId === sessionId) return hasExercises ? <ActiveWorkout /> : <EmptyWorkout />;
  if (!failed) return <WorkoutSkeleton />;
  return (
    <div className="flex h-full flex-col px-5 pb-6">
      <div className="flex flex-1 flex-col justify-center gap-4">
        <h1 className={BIG_TITLE}>Can&apos;t load your workout</h1>
        <p className="text-[17px]">The sets you&apos;ve finished are saved. Check your connection and try again.</p>
      </div>
      <MainButton onClick={retry}>Try again</MainButton>
    </div>
  );
}

function EmptyWorkout() {
  const { defaultRestSeconds } = useUserPreferences();
  const addExercises = useWorkoutStore((s) => s.addExercises);
  const [picking, setPicking] = useState(false);
  return (
    <div className="flex h-full flex-col px-5 pt-[calc(42px+env(safe-area-inset-top))] pb-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[22px] font-semibold tracking-[-0.03em]">New workout</span>
        <Elapsed />
      </div>
      <div className="flex flex-1 flex-col justify-center">
        <h1 className={BIG_TITLE}>What are you starting with?</h1>
      </div>
      <MainButton onClick={() => setPicking(true)}>Add exercise</MainButton>
      <ExercisePicker
        open={picking}
        onOpenChange={setPicking}
        inWorkout={[]}
        onPick={(picked) => addExercises(picked, defaultRestSeconds)}
      />
    </div>
  );
}

/** Asks the first time a rest starts, when it's clear what the alerts are for. */
function askForRestAlerts() {
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  void Notification.requestPermission().then((answer) => {
    if (answer === "granted") void subscribeToPush();
  });
}

type Stopwatch = { localId: string; startedAt: number };
const startedNow = (localId: string): Stopwatch => ({ localId, startedAt: Date.now() });

const holds = (item: WorkoutItem, sessionExerciseId: string | null) =>
  item.members.some((m) => m.sessionExerciseId === sessionExerciseId);

function ActiveWorkout() {
  const units = useUserPreferences();
  const { exercises, updateSet, completeSet, uncompleteSet } = useWorkoutStore();
  const { remaining, sessionExerciseId: restingId } = useRestClock();
  const { finishedFor, clearFinished } = useTimerStore();
  const isDoubleTap = useDoubleTapGuard();

  const items = getItems(exercises);
  const [current, setCurrent] = useState(() => {
    const first = startingItem(items, restingId)!;
    return { id: first.key, index: items.indexOf(first) };
  });
  const [, setSheet] = useState<OpenSheet>(null);
  const [stopwatch, setStopwatch] = useState<Stopwatch | null>(null);
  const pages = useRef<HTMLDivElement>(null);

  // When the current exercise is removed, the next one takes its place.
  const found = items.findIndex((i) => holds(i, current.id));
  const index = found === -1 ? Math.min(current.index, items.length - 1) : found;
  const item = items[index];
  const restingItem = items.find((i) => holds(i, restingId));
  const isRunning = stopwatch !== null;

  const show = (target: WorkoutItem) => {
    setStopwatch(null);
    setCurrent({ id: target.key, index: items.indexOf(target) });
  };

  // The page scrolls sideways when you swipe. This is for every other way of getting around.
  useLayoutEffect(() => {
    const el = pages.current;
    if (el && Math.round(el.scrollLeft / el.clientWidth) !== index)
      el.scrollTo({ left: index * el.clientWidth, behavior: "instant" });
  }, [index, items.length]);

  const onSwipe = (e: React.UIEvent<HTMLDivElement>) => {
    const target = items[Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)];
    if (target && target.key !== item.key) show(target);
  };

  const turnPage = (by: 1 | -1) => {
    const el = pages.current;
    if (el && !isRunning && items[index + by]) el.scrollTo({ left: (index + by) * el.clientWidth });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, [role=dialog]")) return;
      e.preventDefault();
      turnPage(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Told only when you can't see it yourself.
  useEffect(() => {
    if (!finishedFor) return;
    clearFinished();
    const rested = items.find((i) => holds(i, finishedFor));
    const next = rested && nextStep(rested);
    if (next && rested.key !== item.key) toast(`Rest over. ${exerciseName(next.exercise.name)} is ready.`);
  }, [finishedFor, clearFinished, items, item.key]);

  const finish = async (of: WorkoutItem, step: Step) => {
    const id = step.exercise.sessionExerciseId;
    const timer = useTimerStore.getState();
    const rest = restAfter(of, step);
    const next = stepAfter(of, step);
    if (rest !== null && next) {
      const values = describeSet(next.exercise.trackingType, next.set, units);
      const name = exerciseName(next.exercise.name);
      timer.start(rest, id, values ? `Next is ${midSentence(name)}, ${values}` : `Next is ${midSentence(name)}`);
      if (units.restAlerts) askForRestAlerts();
    } else if (timer.isRunning) {
      timer.skip();
    }

    if ((await completeSet(id, step.set.localId)) !== null) return;
    if (useTimerStore.getState().sessionExerciseId === id) useTimerStore.getState().skip();
    toast.error(`Your ${midSentence(step.exercise.name)} set wasn't saved. Check your connection and try again.`);
  };

  const undo = ({ exercise, set }: FinishedSet) => {
    useTimerStore.getState().skip();
    if (set.rir !== null) updateSet(exercise.sessionExerciseId, set.localId, { rir: null });
    void uncompleteSet(exercise.sessionExerciseId, set.localId);
  };

  const startStopwatch = (step: Step) => {
    if (useTimerStore.getState().isRunning) useTimerStore.getState().skip();
    setStopwatch(startedNow(step.set.localId));
  };

  const setRepsLeft = ({ exercise, set }: FinishedSet, rir: number | null) =>
    updateSet(exercise.sessionExerciseId, set.localId, { rir });

  const renderStep = (of: WorkoutItem, step: Step) => {
    const { exercise, set } = step;
    const change = (changes: SetChanges) => updateSet(exercise.sessionExerciseId, set.localId, changes);
    const common = { set, note: <StepNote item={of} step={step} />, onChange: change };
    const onFinish = () => {
      if (!isDoubleTap()) void finish(of, step);
    };
    if (exercise.trackingType === "cardio") return <CardioView key={set.localId} {...common} onFinish={onFinish} />;
    if (exercise.trackingType === "duration")
      return (
        <TimedView
          key={set.localId}
          {...common}
          runningSince={stopwatch?.localId === set.localId ? stopwatch.startedAt : null}
          onStart={() => {
            if (!isDoubleTap()) startStopwatch(step);
          }}
          onStop={(seconds) => {
            if (isDoubleTap()) return;
            setStopwatch(null);
            change({ durationSeconds: seconds });
            void finish(of, step);
          }}
        />
      );
    return <SetView key={set.localId} {...common} exercise={exercise} onFinish={onFinish} />;
  };

  const renderItem = (of: WorkoutItem) => {
    const step = nextStep(of);
    if (!step)
      return (
        <WhatsFree
          items={items}
          currentKey={of.key}
          finished={lastRound(of)}
          rest={restingItem ? { key: restingItem.key, remaining } : null}
          onRepsLeft={setRepsLeft}
          onGo={(target) => {
            if (!isDoubleTap()) show(target);
          }}
          onEnd={() => {
            if (!isDoubleTap()) setSheet("end");
          }}
        />
      );
    if (of === restingItem)
      return (
        <RestView
          remaining={remaining}
          next={step}
          finished={lastRound(of)}
          onAddTime={(seconds) => useTimerStore.getState().addTime(seconds)}
          onRepsLeft={setRepsLeft}
          onUndo={undo}
          onStart={() => {
            if (isDoubleTap()) return;
            useTimerStore.getState().skip();
            if (step.exercise.trackingType === "duration") startStopwatch(step);
          }}
        />
      );
    return renderStep(of, step);
  };

  const arrow = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={by === 1 ? "Next exercise" : "Previous exercise"}
      disabled={isRunning || !items[index + by]}
      onClick={() => turnPage(by)}
      className={cn(
        "fixed top-1/2 hidden size-14 -translate-y-1/2 place-items-center rounded-full bg-secondary outline-none transition-opacity hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-0 lg:grid",
        by === 1 ? "left-[calc(50%+272px)]" : "right-[calc(50%+272px)]",
      )}
    >
      {by === 1 ? <ChevronRight aria-hidden /> : <ChevronLeft aria-hidden />}
    </button>
  );

  return (
    <>
      <WorkoutHeader items={items} currentKey={item.key} onOpenList={() => setSheet("list")} />
      <div
        ref={pages}
        data-testid="pages"
        onScroll={onSwipe}
        className={cn(
          "no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-y-hidden overscroll-x-contain scroll-smooth motion-reduce:scroll-auto",
          isRunning ? "overflow-x-hidden" : "overflow-x-auto",
        )}
      >
        {items.map((i) => (
          <section
            key={i.key}
            aria-label={i.name}
            // Pages out of sight can't be reached with the keyboard or a screen reader.
            aria-hidden={i !== item}
            inert={i !== item}
            className="no-scrollbar flex h-full w-full shrink-0 snap-center snap-always flex-col overflow-y-auto px-5 pb-6"
          >
            <SetLine
              item={i}
              step={nextStep(i)}
              resting={i === restingItem}
              elsewhere={
                restingItem && i !== restingItem
                  ? { name: restingItem.name, remaining, onReturn: () => show(restingItem) }
                  : null
              }
              onOpen={() => setSheet("exercise")}
            />
            {renderItem(i)}
          </section>
        ))}
      </div>
      {arrow(-1)}
      {arrow(1)}
    </>
  );
}
