"use client";

import { useState, useEffect } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, ChevronDown, ChevronUp, GripVertical, History, Link2, Link2Off, MoreHorizontal, Plus, RefreshCw, Timer, Trash2, TrendingUp } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useWorkoutStore, type WorkoutExercise } from "@/stores/workout-store";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { topSetForProgression, lastSetAtTopWeight } from "@/lib/workout/progression";
import { resolveNextSet, formatNextSetLabel } from "@/lib/workout/next-set";
import { SetRow } from "./set-row";
import { ExerciseHistorySheet } from "./exercise-history-sheet";
import { AddExerciseSheet } from "./add-exercise-sheet";

export function muscleColor(muscle: string): string {
  const map: Record<string, string> = {
    chest: "bg-red-500/10 text-red-400 border-red-500/20",
    back: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    shoulders: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    legs: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    hamstrings: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    glutes: "bg-pink-500/10 text-pink-400 border-pink-500/20",
    calves: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    biceps: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    triceps: "bg-teal-500/10 text-teal-400 border-teal-500/20",
    core: "bg-green-500/10 text-green-400 border-green-500/20",
  };
  return map[muscle] ?? "bg-muted text-muted-foreground border-border";
}

function buildSetsProgress(exercise: WorkoutExercise): string {
  const working = exercise.sets.filter(s => !s.isWarmup);
  const completed = working.filter(s => s.completed).length;
  const total = working.length;
  if (total === 0) return "No sets";
  return `${completed}/${total} sets`;
}

const REST_PRESETS = [
  { value: 45, label: "45s" },
  { value: 60, label: "1 min" },
  { value: 90, label: "1:30" },
  { value: 120, label: "2 min" },
  { value: 180, label: "3 min" },
  { value: 300, label: "5 min" },
] as const;

const PROGRESSION_PRESETS = [1.25, 2.5, 5, 10] as const;

type Props = {
  exercise: WorkoutExercise;
  allExercises: WorkoutExercise[];
  isLastInSuperset: boolean;
  /** Superset position, e.g. "A1"; null when the exercise stands alone */
  supersetLabel: string | null;
};

export function ExerciseCard({ exercise, allExercises, isLastInSuperset, supersetLabel }: Props) {
  const { addSet, addWarmupSet, removeExercise, swapExercise, groupAsSuperset, ungroupSuperset, setExerciseRestSeconds, setExerciseProgressionIncrement, setExerciseMaxedOut } = useWorkoutStore();
  const isFinished = useWorkoutStore(state => {
    const ex = state.exercises.find(e => e.sessionExerciseId === exercise.sessionExerciseId);
    if (!ex) return false;
    const working = ex.sets.filter(s => !s.isWarmup);
    return working.length > 0 && working.every(s => s.completed);
  });
  const { weightUnit, defaultRestSeconds, progressionRepTarget } = useUserPreferences();
  const topPrevSet = topSetForProgression(exercise.previousSets);
  const lastPrevSet = topPrevSet ? lastSetAtTopWeight(exercise.previousSets, topPrevSet.weight) : null;
  const weightWillProgress = exercise.trackingType === 'weight_reps'
    && !exercise.isMaxedOut
    && lastPrevSet != null
    && lastPrevSet.reps >= progressionRepTarget;
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    if (isFinished) setIsCollapsed(true);
  }, [isFinished]);

  function handleToggleCollapse() {
    setIsCollapsed(prev => !prev);
  }
  const [showHistory, setShowHistory] = useState(false);
  const [showSwap, setShowSwap] = useState(false);
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [showRestTimer, setShowRestTimer] = useState(false);
  const [pendingRestSeconds, setPendingRestSeconds] = useState(exercise.restSeconds);
  const [showProgressionPicker, setShowProgressionPicker] = useState(false);
  const [pendingIncrement, setPendingIncrement] = useState(exercise.progressionIncrement);
  const [pendingMaxedOut, setPendingMaxedOut] = useState(exercise.isMaxedOut);
  const [customIncrement, setCustomIncrement] = useState("");

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: exercise.sessionExerciseId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  // Exercises that can be grouped with: not this one, not already in same superset
  const groupableExercises = allExercises.filter(
    (e) =>
      e.sessionExerciseId !== exercise.sessionExerciseId &&
      (e.supersetGroup === null || e.supersetGroup !== exercise.supersetGroup)
  );
  const isInSuperset = exercise.supersetGroup !== null;
  const supersetTag = supersetLabel && (
    <span className="shrink-0 rounded-sm bg-primary/20 px-1.5 py-0.5 text-xs font-bold tabular-nums">
      {supersetLabel}
    </span>
  );

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        className={`rounded-xl bg-card ${
          // In a superset the surrounding group draws the outline
          isInSuperset ? "" : "shadow-xs ring-1 ring-foreground/10"
        }`}
      >
        {isCollapsed ? (
          <button
            className="flex w-full items-center gap-2 px-3 py-3 text-left"
            onClick={handleToggleCollapse}
          >
            <span
              className="touch-none cursor-grab text-muted-foreground/40 active:cursor-grabbing"
              {...attributes}
              {...listeners}
              onClick={e => e.stopPropagation()}
            >
              <GripVertical className="h-5 w-5" />
            </span>
            {supersetTag}
            <span className="min-w-0 flex-1 truncate font-semibold">{exercise.name}</span>
            {exercise.isMaxedOut && <Badge variant="outline" className="shrink-0">Maxed</Badge>}
            <span className="shrink-0 text-sm text-muted-foreground">
              {buildSetsProgress(exercise)}
            </span>
            {isFinished && (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary">
                <Check className="h-3 w-3 text-primary-foreground" />
              </span>
            )}
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        ) : (
        <>
        {/* Card header */}
        <div className="flex items-center gap-2 px-3 py-2.5">
          <button
            className="touch-none cursor-grab text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-5 w-5" />
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-2">
            {supersetTag}
            <p className="truncate font-semibold">{exercise.name}</p>
            {exercise.isMaxedOut && <Badge variant="outline" className="shrink-0">Maxed</Badge>}
          </div>

          <button
            className="p-1 text-muted-foreground/40 hover:text-muted-foreground"
            onClick={handleToggleCollapse}
          >
            <ChevronUp className="h-4 w-4" />
          </button>

          <button
            className="p-1 text-muted-foreground/40 hover:text-muted-foreground"
            onClick={() => setShowHistory(true)}
          >
            <History className="h-4 w-4" />
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-1 text-muted-foreground/40 hover:text-muted-foreground">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setShowSwap(true)}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Swap exercise
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => { setPendingRestSeconds(exercise.restSeconds); setShowRestTimer(true); }}>
                <Timer className="mr-2 h-4 w-4" />
                Edit rest timer
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => { setPendingIncrement(exercise.progressionIncrement); setPendingMaxedOut(exercise.isMaxedOut); setCustomIncrement(""); setShowProgressionPicker(true); }}>
                <TrendingUp className="mr-2 h-4 w-4" />
                Edit progression
              </DropdownMenuItem>
              {isInSuperset ? (
                <DropdownMenuItem onClick={() => ungroupSuperset(exercise.sessionExerciseId)}>
                  <Link2Off className="mr-2 h-4 w-4" />
                  Ungroup superset
                </DropdownMenuItem>
              ) : (
                groupableExercises.length > 0 && (
                  <DropdownMenuItem onClick={() => setShowGroupPicker(true)}>
                    <Link2 className="mr-2 h-4 w-4" />
                    Group as superset
                  </DropdownMenuItem>
                )
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => {
                  if (exercise.sets.some((s) => s.completed)) {
                    setShowRemoveConfirm(true);
                  } else {
                    removeExercise(exercise.sessionExerciseId);
                  }
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Column headers */}
        {exercise.sets.length > 0 && (
          <div className={`grid gap-1 border-t border-border/40 bg-muted/20 px-3 py-1 text-xs font-medium text-muted-foreground ${
            exercise.trackingType === 'duration'
              ? 'grid-cols-[36px_1fr_52px]'
              : exercise.trackingType === 'cardio'
              ? 'grid-cols-[36px_1fr_1fr_1fr_52px]'
              : 'grid-cols-[36px_1fr_60px_52px_52px]'
          }`}>
            <span className="text-center">Set</span>
            {exercise.trackingType === 'duration' ? (
              <span className="text-center">Duration</span>
            ) : exercise.trackingType === 'cardio' ? (
              <>
                <span className="text-center">Duration</span>
                <span className="text-center">Dist</span>
                <span className="text-center">Incline %</span>
              </>
            ) : (
              <>
                <span className="text-center">Weight ({weightUnit})</span>
                <span className="text-center">Reps</span>
                <span className="text-center">RIR</span>
              </>
            )}
            <span />
          </div>
        )}

        {/* Set rows */}
        <div className="divide-y divide-border/40">
          {(() => {
            const workingSets = exercise.sets.filter(s => !s.isWarmup);
            const lastWorkingSetId = workingSets.length > 0 ? workingSets[workingSets.length - 1].localId : null;
            return exercise.sets.map((set) => {
              const nextSet = resolveNextSet(exercise, allExercises, set.localId);
              const nextSetLabel = nextSet ? formatNextSetLabel(nextSet.exercise, nextSet.set, weightUnit) : null;
              return (
                <SetRow
                  key={set.localId}
                  set={set}
                  sessionExerciseId={exercise.sessionExerciseId}
                  previousSet={exercise.previousSets?.[set.setNumber - 1] ?? null}
                  isLastInSuperset={isLastInSuperset}
                  isLastSet={set.localId === lastWorkingSetId}
                  trackingType={exercise.trackingType}
                  restSeconds={exercise.restSeconds}
                  progressionIncrement={exercise.progressionIncrement}
                  weightWillProgress={weightWillProgress}
                  nextSetLabel={nextSetLabel}
                />
              );
            });
          })()}
        </div>

        {/* Add set */}
        <div className="flex divide-x divide-border/40 border-t border-border/40">
          <button
            className="flex flex-1 items-center justify-center gap-1.5 px-3 py-3 text-sm text-amber-400 transition-colors hover:bg-amber-500/10"
            onClick={() => addWarmupSet(exercise.sessionExerciseId)}
          >
            <Plus className="h-4 w-4" />
            Warm-up
          </button>
          <button
            className="flex flex-1 items-center justify-center gap-1.5 px-3 py-3 text-sm text-primary transition-colors hover:bg-primary/10"
            onClick={() => addSet(exercise.sessionExerciseId)}
          >
            <Plus className="h-4 w-4" />
            Add set
          </button>
        </div>
        </>
        )}
      </div>

      {/* Superset group picker dialog */}
      <Dialog open={showGroupPicker} onOpenChange={setShowGroupPicker}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Group with exercise</DialogTitle>
          </DialogHeader>
          <div className="space-y-1 pt-1">
            {groupableExercises.map((e) => (
              <button
                key={e.sessionExerciseId}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/50"
                onClick={async () => {
                  await groupAsSuperset([exercise.sessionExerciseId, e.sessionExerciseId]);
                  setShowGroupPicker(false);
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.name}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${muscleColor(e.muscleGroup)}`}
                >
                  {e.muscleGroup}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showRemoveConfirm} onOpenChange={setShowRemoveConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove exercise?</AlertDialogTitle>
            <AlertDialogDescription>
              {exercise.name} has completed sets that will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => removeExercise(exercise.sessionExerciseId)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ExerciseHistorySheet
        open={showHistory}
        onOpenChange={setShowHistory}
        exerciseId={exercise.exerciseId}
        exerciseName={exercise.name}
      />

      <AddExerciseSheet
        open={showSwap}
        onOpenChange={setShowSwap}
        mode="swap"
        filterMuscleGroup={exercise.muscleGroup}
        onSelect={(ex) => {
          swapExercise(exercise.sessionExerciseId, {
            id: ex.id,
            name: ex.name,
            muscle_group: ex.muscle_group,
            equipment: ex.equipment,
          }, defaultRestSeconds);
          setShowSwap(false);
        }}
      />

      <Dialog open={showRestTimer} onOpenChange={setShowRestTimer}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Rest Timer</DialogTitle>
          </DialogHeader>
          <RadioGroup
            value={String(pendingRestSeconds)}
            onValueChange={(v) => setPendingRestSeconds(Number(v))}
            className="gap-1 py-1"
          >
            {REST_PRESETS.map(({ value, label }) => (
              <label
                key={value}
                htmlFor={`rest-ex-${value}`}
                className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50 has-[[data-state=checked]]:bg-primary/10"
              >
                <span className="text-sm font-medium">{label}</span>
                <RadioGroupItem value={String(value)} id={`rest-ex-${value}`} />
              </label>
            ))}
          </RadioGroup>
          <DialogFooter>
            <Button
              className="w-full"
              onClick={() => {
                setExerciseRestSeconds(exercise.sessionExerciseId, pendingRestSeconds);
                setShowRestTimer(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showProgressionPicker} onOpenChange={setShowProgressionPicker}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Weight Increment</DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">Maxed out</p>
              <p className="text-xs text-muted-foreground">Equipment can&apos;t go heavier — add reps instead</p>
            </div>
            <Switch checked={pendingMaxedOut} onCheckedChange={setPendingMaxedOut} />
          </div>
          {!pendingMaxedOut && (
            <>
              <RadioGroup
                value={customIncrement ? "" : String(pendingIncrement)}
                onValueChange={(v) => { setPendingIncrement(Number(v)); setCustomIncrement(""); }}
                className="gap-1 py-1"
              >
                {PROGRESSION_PRESETS.map((value) => (
                  <label
                    key={value}
                    htmlFor={`prog-ex-${value}`}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50 has-[[data-state=checked]]:bg-primary/10"
                  >
                    <span className="text-sm font-medium">{value} {weightUnit}</span>
                    <RadioGroupItem value={String(value)} id={`prog-ex-${value}`} />
                  </label>
                ))}
              </RadioGroup>
              <div className="flex items-center gap-2 px-1">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Custom (e.g. 3.75)"
                  value={customIncrement}
                  onChange={(e) => {
                    const raw = e.target.value.replace(",", ".");
                    setCustomIncrement(e.target.value);
                    const parsed = parseFloat(raw);
                    if (!isNaN(parsed) && parsed > 0) setPendingIncrement(parsed);
                  }}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
                <span className="shrink-0 text-sm text-muted-foreground">{weightUnit}</span>
              </div>
            </>
          )}
          <DialogFooter>
            <Button
              className="w-full"
              onClick={() => {
                if (pendingMaxedOut !== exercise.isMaxedOut) setExerciseMaxedOut(exercise.sessionExerciseId, pendingMaxedOut);
                if (!pendingMaxedOut) setExerciseProgressionIncrement(exercise.sessionExerciseId, pendingIncrement);
                setShowProgressionPicker(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
