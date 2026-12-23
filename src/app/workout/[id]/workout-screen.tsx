"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { MainButton } from "@/components/stark/main-button";
import { CardioView } from "@/components/workout/cardio-view";
import { ExercisePicker } from "@/components/workout/exercise-picker";
import { RestView } from "@/components/workout/rest-view";
import { SetLine } from "@/components/workout/set-line";
import { SetView, type SetChanges } from "@/components/workout/set-view";
import { StepNote } from "@/components/workout/step-note";
import { TimedView } from "@/components/workout/timed-view";
import { useDoubleTapGuard } from "@/components/workout/use-double-tap-guard";
import { useEarlierBests } from "@/components/workout/use-earlier-bests";
import { useEndWorkout } from "@/components/workout/use-end-workout";
import { useRestClock } from "@/components/workout/use-rest-clock";
import { WhatsFree } from "@/components/workout/whats-free";
import { Elapsed, WorkoutHeader } from "@/components/workout/workout-header";
import { WorkoutSheets, type OpenSheet } from "@/components/workout/workout-sheets";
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
  stepFor,
  workingSets,
  type FinishedSet,
  type Step,
  type WorkoutItem,
} from "@/lib/workout/items";
import { useTimerStore } from "@/stores/timer-store";
import { useWorkoutStore } from "@/stores/workout-store";

const BIG_TITLE = "text-[min(46px,13vw)] leading-[1.05] font-semibold tracking-[-0.05em]";

const TEXT_BUTTON =
  "mt-2 -mb-2 min-h-11 shrink-0 self-center rounded-lg px-3 font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

type WorkoutScreenProps = {
  sessionId: string;
  /** Opens the picker right away, for a workout started empty. */
  pickFirst?: boolean;
};

export function WorkoutScreen({ sessionId, pickFirst = false }: WorkoutScreenProps) {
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

  if (loadedId === sessionId) return hasExercises ? <ActiveWorkout /> : <EmptyWorkout pickFirst={pickFirst} />;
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

function EmptyWorkout({ pickFirst }: { pickFirst: boolean }) {
  const { defaultRestSeconds } = useUserPreferences();
  const addExercises = useWorkoutStore((s) => s.addExercises);
  const { discard } = useEndWorkout();
  const [picking, setPicking] = useState(pickFirst);

  // Only once: not after a reload, or when you remove every exercise again.
  useEffect(() => {
    if (pickFirst) window.history.replaceState(null, "", window.location.pathname);
  }, [pickFirst]);

  // Nothing is lost, so it doesn't ask first.
  const cancel = () =>
    discard().catch(() => toast.error("Couldn't cancel the workout. Check your connection and try again."));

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
      <button type="button" onClick={cancel} className={TEXT_BUTTON}>
        Cancel workout
      </button>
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
  const { exercises, updateSet, completeSet, uncompleteSet, deleteSet } = useWorkoutStore();
  const ending = useEndWorkout();
  const { remaining, sessionExerciseId: restingId } = useRestClock();
  const { finishedFor, clearFinished } = useTimerStore();
  const isDoubleTap = useDoubleTapGuard();
  const earlierBests = useEarlierBests(exercises);

  const items = getItems(exercises);
  const [current, setCurrent] = useState(() => {
    const first = startingItem(items, restingId)!;
    return { id: first.key, index: items.indexOf(first) };
  });
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [stopwatch, setStopwatch] = useState<Stopwatch | null>(null);
  /** A set picked from the exercise's sheet. It shows in place of the next set, and changes once it's saved. */
  const [chosen, setChosen] = useState<{ localId: string; draft: SetChanges } | null>(null);
  const [deleting, setDeleting] = useState<Step | null>(null);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const pages = useRef<HTMLDivElement>(null);

  // When the current exercise is removed, the next one takes its place.
  const found = items.findIndex((i) => holds(i, current.id));
  const index = found === -1 ? Math.min(current.index, items.length - 1) : found;
  const item = items[index];
  const restingItem = items.find((i) => holds(i, restingId));
  const rest = restingItem ? { key: restingItem.key, remaining } : null;
  const isRunning = stopwatch !== null;
  const chosenStep = chosen && stepFor(item, chosen.localId);

  const show = (target: WorkoutItem) => {
    setStopwatch(null);
    setChosen(null);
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

  const undo = async ({ exercise, set }: FinishedSet) => {
    useTimerStore.getState().skip();
    if (set.rir !== null) updateSet(exercise.sessionExerciseId, set.localId, { rir: null });
    if (await uncompleteSet(exercise.sessionExerciseId, set.localId)) return;
    toast.error("Couldn't undo the set. Check your connection and try again.");
  };

  const startStopwatch = (step: Step) => {
    if (useTimerStore.getState().isRunning) useTimerStore.getState().skip();
    setStopwatch(startedNow(step.set.localId));
  };

  const setRepsLeft = ({ exercise, set }: FinishedSet, rir: number | null) =>
    updateSet(exercise.sessionExerciseId, set.localId, { rir });

  const remove = async ({ exercise, set }: Step) => {
    if (!(await deleteSet(exercise.sessionExerciseId, set.localId))) throw new Error("Couldn't delete the set");
    setChosen(null);
    setSheet("exercise");
  };

  const askToDelete = (step: Step) => {
    if (step.set.completed) {
      setDeleting(step);
      setDeleteOpen(true);
    } else {
      remove(step).catch(() => toast.error("Couldn't delete the set. Check your connection and try again."));
    }
  };

  const renderStep = (of: WorkoutItem, step: Step, draft?: SetChanges) => {
    const { exercise } = step;
    const set = { ...step.set, ...draft };
    const update = (changes: SetChanges) => updateSet(exercise.sessionExerciseId, set.localId, changes);
    const save = (last?: SetChanges) => {
      setStopwatch(null);
      if (draft || last) update({ ...draft, ...last });
      setChosen(null);
      if (set.completed) setSheet("exercise");
      else void finish(of, step);
    };
    const guarded = (action: () => void) => () => {
      if (!isDoubleTap()) action();
    };

    const canDelete = set.isWarmup || workingSets(exercise).length > 1;
    const common = {
      // Another view when it's picked from the sheet, so it never shows a number typed for the other
      key: draft ? `${set.localId} chosen` : set.localId,
      set,
      action: set.completed ? "Save changes" : undefined,
      onChange: (changes: SetChanges) =>
        draft ? setChosen({ localId: set.localId, draft: { ...draft, ...changes } }) : update(changes),
      note: !draft ? (
        <StepNote item={of} step={step} earlierBests={earlierBests.get(exercise.exerciseId)} />
      ) : (
        canDelete && (
          <button
            type="button"
            onClick={() => askToDelete(step)}
            className="min-h-11 rounded-lg px-3 text-[16px] font-medium text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Delete set
          </button>
        )
      ),
    };
    const { key, ...props } = common;
    if (exercise.trackingType === "cardio")
      return <CardioView key={key} {...props} onFinish={guarded(() => save())} />;
    if (exercise.trackingType === "duration")
      return (
        <TimedView
          key={key}
          {...props}
          runningSince={stopwatch?.localId === set.localId ? stopwatch.startedAt : null}
          onStart={guarded(() => (set.completed ? save() : startStopwatch(step)))}
          onStop={(seconds) => {
            if (!isDoubleTap()) save({ durationSeconds: seconds });
          }}
        />
      );
    return <SetView key={key} {...props} exercise={exercise} onFinish={guarded(() => save())} />;
  };

  const renderItem = (of: WorkoutItem) => {
    if (chosen && chosenStep && of === item) return renderStep(of, chosenStep, chosen.draft);
    const step = nextStep(of);
    if (!step)
      return (
        <WhatsFree
          items={items}
          currentKey={of.key}
          finished={lastRound(of)}
          rest={rest}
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

  const setLine = (of: WorkoutItem) => {
    const picked = of === item ? chosenStep : null;
    const isShowingRest = of === restingItem && !picked;
    return (
      <SetLine
        item={of}
        step={picked ?? nextStep(of)}
        resting={isShowingRest}
        elsewhere={
          restingItem && !isShowingRest
            ? { name: restingItem.name, remaining, onReturn: () => show(restingItem) }
            : null
        }
        onOpen={() => {
          setChosen(null);
          setSheet("exercise");
        }}
      />
    );
  };

  if (ending.state === "failed" || (ending.state === "saving" && sheet !== "end"))
    return (
      <div className="flex h-full flex-col px-5 pb-6">
        <div className="flex flex-1 flex-col justify-center gap-4">
          <h1 className={BIG_TITLE}>Couldn&apos;t end the workout</h1>
          <p className="text-[17px]">
            Stark can&apos;t reach the server. The sets you&apos;ve finished are still here. Check your connection and
            try again.
          </p>
        </div>
        <MainButton pending={ending.state === "saving"} onClick={ending.end}>
          Try again
        </MainButton>
        <button type="button" onClick={ending.goBack} className={TEXT_BUTTON}>
          Back to workout
        </button>
      </div>
    );

  return (
    <>
      <WorkoutHeader items={items} currentKey={item.key} onOpenList={() => setSheet("list")} />
      <div
        ref={pages}
        data-testid="pages"
        onScroll={onSwipe}
        className={cn(
          // `relative` keeps the hidden screen reader text in here, or the whole page could slide sideways.
          "no-scrollbar relative flex min-h-0 flex-1 snap-x snap-mandatory overflow-y-hidden overscroll-x-contain scroll-smooth motion-reduce:scroll-auto",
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
            {setLine(i)}
            {renderItem(i)}
          </section>
        ))}
      </div>
      {arrow(-1)}
      {arrow(1)}
      <WorkoutSheets
        sheet={sheet}
        onSheet={setSheet}
        items={items}
        item={item}
        rest={rest}
        ending={ending.state === "saving"}
        onGo={show}
        onChooseSet={(_, set) => {
          setStopwatch(null);
          setChosen({ localId: set.localId, draft: {} });
        }}
        onEnd={() => ending.end().then(() => setSheet(null))}
        onDiscard={ending.discard}
      />
      <ConfirmSheet
        open={isDeleteOpen}
        onOpenChange={setDeleteOpen}
        title={deleting?.set.isWarmup ? "Delete the warm-up?" : `Delete set ${deleting?.position}?`}
        description={
          deleting &&
          `You did ${describeSet(deleting.exercise.trackingType, deleting.set, units)}. You can't undo this.`
        }
        keepLabel="Keep set"
        deleteLabel="Delete set"
        onConfirm={async () => {
          if (deleting) await remove(deleting);
        }}
      />
    </>
  );
}
