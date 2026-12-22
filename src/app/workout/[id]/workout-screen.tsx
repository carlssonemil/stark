"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Flag, Link2, Loader, Plus, Trash2 } from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useWorkoutStore } from "@/stores/workout-store";
import { useTemplateStore } from "@/stores/template-store";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { ExerciseCard } from "@/components/workout/exercise-card";
import { RestTimerSheet } from "@/components/workout/rest-timer-sheet";
import { AddExerciseSheet } from "@/components/workout/add-exercise-sheet";

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0)
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function WorkoutScreen({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const {
    sessionId: storedId,
    exercises,
    startedAt,
    templateId,
    initialTemplateExerciseIds,
    loadSession,
    reorderExercises,
    endWorkout,
    cancelWorkout,
  } = useWorkoutStore();
  const { syncFromSession, createFromSession } = useTemplateStore();
  const { weightUnit } = useUserPreferences();

  const [sessionLoading, setSessionLoading] = useState(storedId !== sessionId);
  const [discarding, setDiscarding] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [ending, setEnding] = useState(false);
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const startRef = useRef<Date>(new Date());

  // Template update prompt state
  const [templatePromptOpen, setTemplatePromptOpen] = useState(false);
  const [pendingCompletedId, setPendingCompletedId] = useState<string | null>(null);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [templatePromptView, setTemplatePromptView] = useState<"main" | "newName">("main");

  // Load session if not already in store
  useEffect(() => {
    if (storedId !== sessionId) {
      loadSession(sessionId)
        .catch(() => toast.error("Couldn't load the workout. Check your connection."))
        .then(() => setSessionLoading(false));
    }
  }, [sessionId, storedId, loadSession]);

  // Sync startRef when store hydrates
  useEffect(() => {
    if (startedAt) {
      startRef.current = startedAt;
      setElapsed(Math.floor((Date.now() - startedAt.getTime()) / 1000));
    }
  }, [startedAt]);

  // Elapsed timer tick
  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current.getTime()) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      await reorderExercises(String(active.id), String(over.id));
    }
  }

  async function handleCancelWorkout() {
    const capturedId = storedId;
    setDiscarding(true);
    await cancelWorkout();
    router.push(`/?discarded=${capturedId}`);
  }

  async function handleEndWorkout() {
    // Capture template change info BEFORE store resets
    const capturedTemplateId = templateId;
    const currentExerciseIds = exercises.map((e) => e.exerciseId);
    // Ignore order (exercises may be randomized) — only flag a change if the
    // set of exercises itself differs from the template.
    const hasTemplateChange =
      capturedTemplateId !== null &&
      JSON.stringify([...currentExerciseIds].sort()) !==
        JSON.stringify([...initialTemplateExerciseIds].sort());

    setEnding(true);
    try {
      const completedId = await endWorkout();
      if (!completedId) {
        router.refresh();
        router.push("/");
        return;
      }

      if (hasTemplateChange) {
        setPendingCompletedId(completedId);
        setPendingTemplateId(capturedTemplateId);
        setTemplatePromptView("main");
        setTemplatePromptOpen(true);
      } else {
        router.push(`/workout/rate/${completedId}`);
      }
    } catch {
      toast.error("Failed to save workout");
      setEnding(false);
    }
  }

  function handleSyncTemplate() {
    if (!pendingTemplateId || !pendingCompletedId) return;
    setTemplatePromptOpen(false);
    router.push(`/workout/rate/${pendingCompletedId}`);
    syncFromSession(pendingTemplateId, pendingCompletedId).catch(() =>
      toast.error("Failed to update template")
    );
  }

  function handleCreateNewTemplate() {
    if (!pendingCompletedId || !newTemplateName.trim()) return;
    setTemplatePromptOpen(false);
    router.push(`/workout/rate/${pendingCompletedId}`);
    createFromSession(newTemplateName.trim(), pendingCompletedId);
  }

  const exerciseIds = exercises.map((e) => e.sessionExerciseId);
  const totalSets = exercises.reduce(
    (acc, e) => acc + e.sets.filter((s) => s.completed && !s.isWarmup).length,
    0
  );
  const totalVolume = exercises.reduce(
    (acc, e) =>
      acc +
      e.sets
        .filter((s) => s.completed && !s.isWarmup)
        .reduce((s, set) => s + set.weight * set.reps, 0),
    0
  );

  // For each exercise, compute whether it's the last in its superset group
  // (used to determine when to start the rest timer)
  function isLastInSuperset(exercise: typeof exercises[number]) {
    if (exercise.supersetGroup === null) return true; // not in superset → always start timer
    const groupMembers = exercises.filter((e) => e.supersetGroup === exercise.supersetGroup);
    const sorted = [...groupMembers].sort((a, b) => a.order - b.order);
    return sorted[sorted.length - 1]?.sessionExerciseId === exercise.sessionExerciseId;
  }

  // Lifters' notation: letter = superset, number = position within it (A1, A2, B1…)
  const supersetGroups = [
    ...new Set(exercises.flatMap((e) => (e.supersetGroup === null ? [] : [e.supersetGroup]))),
  ];
  function supersetLabel(exercise: typeof exercises[number]) {
    if (exercise.supersetGroup === null) return null;
    const letter = String.fromCharCode(65 + supersetGroups.indexOf(exercise.supersetGroup));
    const members = exercises.filter((e) => e.supersetGroup === exercise.supersetGroup);
    return `${letter}${members.indexOf(exercise) + 1}`;
  }

  if (discarding) return null;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-border/50 px-4 py-3">
        <div>
          <p className="font-mono text-lg font-semibold tabular-nums">
            {formatDuration(elapsed)}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>
            {exercises.length} exercise{exercises.length !== 1 ? "s" : ""}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {/* Discard */}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Discard workout?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete this session and all recorded sets. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep going</AlertDialogCancel>
                <AlertDialogAction onClick={handleCancelWorkout}>
                  Discard workout
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* End / save */}
          <AlertDialog open={endDialogOpen} onOpenChange={(open) => { if (!ending) setEndDialogOpen(open); }}>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" className="shrink-0" onClick={() => setEndDialogOpen(true)}>
                <Flag className="mr-1.5 h-4 w-4" />
                End
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              {ending ? (
                <div className="flex flex-col items-center gap-3 py-6">
                  <Loader className="h-8 w-8 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">Saving workout…</p>
                </div>
              ) : (
                <>
                  <AlertDialogHeader>
                    <AlertDialogTitle>End workout?</AlertDialogTitle>
                  </AlertDialogHeader>
                  <div className="grid grid-cols-3 gap-2 px-1 py-2">
                    <div className="flex flex-col items-center gap-0.5 rounded-lg bg-muted/50 px-2 py-3">
                      <span className="text-lg font-bold tabular-nums">{formatDuration(elapsed)}</span>
                      <span className="text-xs text-muted-foreground">Duration</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5 rounded-lg bg-muted/50 px-2 py-3">
                      <span className="text-lg font-bold">{exercises.length}</span>
                      <span className="text-xs text-muted-foreground">Exercise{exercises.length !== 1 ? "s" : ""}</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5 rounded-lg bg-muted/50 px-2 py-3">
                      <span className="text-lg font-bold tabular-nums">{totalVolume > 0 ? totalVolume.toLocaleString() : "—"}</span>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">Volume ({weightUnit})</span>
                    </div>
                  </div>
                  <AlertDialogDescription className="text-center text-xs">
                    {totalSets > 0
                      ? `${totalSets} working set${totalSets !== 1 ? "s" : ""} logged · session will be saved`
                      : "No sets logged yet · session will still be saved"}
                  </AlertDialogDescription>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep going</AlertDialogCancel>
                    <Button onClick={handleEndWorkout}>End workout</Button>
                  </AlertDialogFooter>
                </>
              )}
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </header>

      {/* Exercise list */}
      <div className="flex-1 overflow-y-auto p-4">
        {sessionLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-3">
          {exercises.length === 0 && (
            <Empty className="border-0 py-16">
              <EmptyHeader>
                <EmptyTitle>No exercises yet</EmptyTitle>
                <EmptyDescription>Add your first exercise to get started</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <AddExerciseSheet>
                  <Button>Add Exercise</Button>
                </AddExerciseSheet>
              </EmptyContent>
            </Empty>
          )}

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={exerciseIds}
              strategy={verticalListSortingStrategy}
            >
              {exercises.map((exercise, idx) => {
                const prevEx = exercises[idx - 1];
                const nextEx = exercises[idx + 1];
                const inSuperset = exercise.supersetGroup !== null;
                const isFirstInGroup =
                  inSuperset &&
                  prevEx?.supersetGroup !== exercise.supersetGroup;
                const isLastInGroup =
                  inSuperset &&
                  nextEx?.supersetGroup !== exercise.supersetGroup;
                return (
                  <div
                    key={exercise.sessionExerciseId}
                    className={cn(
                      // Members stay flat siblings (sortable needs that) and
                      // join edge to edge to read as a single card.
                      inSuperset && "border-x border-primary/40 bg-card",
                      isFirstInGroup && "rounded-t-xl border-t",
                      isLastInGroup && "rounded-b-xl border-b",
                      inSuperset && !isLastInGroup && "mb-0"
                    )}
                  >
                    {isFirstInGroup && (
                      <div className="flex items-center gap-2 rounded-t-xl bg-primary/10 px-3 py-2 text-xs">
                        <Link2 className="h-4 w-4 shrink-0 text-primary" />
                        <span className="font-semibold">Superset</span>
                        <span className="ml-auto text-muted-foreground">Rest after each round</span>
                      </div>
                    )}
                    {inSuperset && !isFirstInGroup && (
                      <div className="h-px bg-primary/40" />
                    )}

                    <ExerciseCard
                      exercise={exercise}
                      allExercises={exercises}
                      isLastInSuperset={isLastInSuperset(exercise)}
                      supersetLabel={supersetLabel(exercise)}
                    />
                  </div>
                );
              })}
            </SortableContext>
          </DndContext>

          <div className="h-2" />
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <div className="shrink-0 border-t border-border/50 p-4">
        <AddExerciseSheet>
          <Button variant="outline" className="w-full">
            <Plus className="mr-2 h-4 w-4" />
            Add Exercise
          </Button>
        </AddExerciseSheet>
      </div>

      {/* Rest timer overlay */}
      <RestTimerSheet />

      {/* Template update prompt */}
      <Dialog open={templatePromptOpen} onOpenChange={setTemplatePromptOpen}>
        <DialogContent className="sm:max-w-sm">
          {templatePromptView === "main" ? (
            <>
              <DialogHeader>
                <DialogTitle>Update template?</DialogTitle>
                <DialogDescription>
                  You changed the exercises in this workout. What would you like
                  to do with your template?
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="flex-col gap-2 sm:flex-col">
                <Button
                  className="w-full"
                  onClick={handleSyncTemplate}
                >
                  Yes, update template
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setTemplatePromptView("newName")}
                >
                  Save as new template
                </Button>
                <Button
                  variant="ghost"
                  className="w-full text-muted-foreground"
                  onClick={() => {
                    setTemplatePromptOpen(false);
                    router.push(`/workout/rate/${pendingCompletedId}`);
                  }}
                >
                  Keep template as-is
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>New template name</DialogTitle>
                <DialogDescription>
                  This workout will be saved as a new template.
                </DialogDescription>
              </DialogHeader>
              <Input
                placeholder="e.g. Push Day B"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                autoFocus
              />
              <DialogFooter className="flex-col gap-2 sm:flex-col">
                <Button
                  className="w-full"
                  onClick={handleCreateNewTemplate}
                  disabled={!newTemplateName.trim()}
                >
                  Create &amp; continue
                </Button>
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={() => setTemplatePromptView("main")}
                >
                  Back
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
