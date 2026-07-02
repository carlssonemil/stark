"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Dumbbell, Loader, Pencil, Plus, Trash2, Trophy, Weight, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { AddExerciseSheet } from "@/components/workout/add-exercise-sheet";
import { muscleColor } from "@/components/workout/exercise-card";
import { formatSetDuration } from "@/lib/workout/next-set";
import { formatDistance, metersToUnit, unitToMeters, type DistanceUnit } from "@/lib/utils";
import { useUserPreferences } from "@/contexts/user-preferences-context";

// ─── Types ───────────────────────────────────────────────────────────────────

type SetInfo = {
  id: string;
  weight: number;
  reps: number;
  rir: number | null;
  is_warmup: boolean;
  set_number: number;
  duration_seconds: number | null;
  distance: number | null;
  incline: number | null;
  completed_at: string | null;
};

type ExerciseInfo = {
  id: string;
  order: number;
  exercise: { id: string; name: string; muscle_group: string; tracking_type: string };
  sets: SetInfo[];
};

type SessionData = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  totalVolume: number | null;
  rating: number | null;
  ratingComment: string | null;
  templateName: string | null;
  exercises: ExerciseInfo[];
  prs: Array<{ exerciseId: string; exerciseName: string; recordType: string; value: number }>;
};

// Edit mode types
type EditSet = {
  id: string | null;     // null = newly added
  weight: string;
  reps: string;
  durationSeconds: string;
  distance: string;
  incline: string;
  isWarmup: boolean;
  toDelete: boolean;
};

type EditExercise = {
  id: string | null;     // null = newly added session_exercise
  exerciseId: string;
  name: string;
  muscleGroup: string;
  trackingType: string;
  order: number;
  sets: EditSet[];
  toDelete: boolean;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const PR_LABELS: Record<string, string> = {
  max_weight: "Max Weight",
  max_reps: "Max Reps",
  max_volume: "Max Volume",
  max_e1rm: "Best e1RM",
};

const RATING_EMOJI: Record<number, string> = {
  1: "😫",
  2: "😕",
  3: "😐",
  4: "🙂",
  5: "💪",
};

function formatDuration(startedAt: string, endedAt: string | null): string {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : Date.now();
  const seconds = Math.floor((end - start) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function formatVolume(vol: number | null): string {
  if (!vol) return "—";
  return `${Math.round(vol).toLocaleString()} kg`;
}

function bestSet(sets: SetInfo[]): SetInfo | null {
  const working = sets.filter((s) => !s.is_warmup && s.reps > 0);
  if (working.length === 0) return null;
  return working.reduce((best, s) => {
    const be = Number(best.weight) * (1 + Number(best.reps) / 30);
    const se = Number(s.weight) * (1 + Number(s.reps) / 30);
    return se > be ? s : best;
  });
}

// ─── Data fetching ────────────────────────────────────────────────────────────

async function fetchSessionData(sessionId: string): Promise<SessionData | null> {
  const supabase = createClient();

  const [{ data: session }, { data: sessionExercises }, { data: prs }] =
    await Promise.all([
      supabase
        .from("workout_sessions")
        .select("id, started_at, ended_at, total_volume, rating, rating_comment, workout_templates(name)")
        .eq("id", sessionId)
        .single(),
      supabase
        .from("session_exercises")
        .select(
          "id, order, exercises(id, name, muscle_group, tracking_type), sets(id, weight, reps, rir, is_warmup, set_number, duration_seconds, distance, incline, completed_at)"
        )
        .eq("session_id", sessionId)
        .order("order"),
      // PRs where the set belongs to this session
      supabase
        .from("personal_records")
        .select(
          "exercise_id, record_type, value, exercises(name), sets!inner(session_exercises!inner(session_id))"
        )
        .eq("sets.session_exercises.session_id", sessionId),
    ]);

  if (!session) return null;

  const exercises: ExerciseInfo[] = ((sessionExercises ?? []) as any[]).map(
    (se) => ({
      id: se.id,
      order: se.order,
      exercise: se.exercises as { id: string; name: string; muscle_group: string; tracking_type: string },
      sets: ((se.sets ?? []) as SetInfo[])
        .filter((s) => s.completed_at !== null)
        .sort((a, b) => a.set_number - b.set_number),
    })
  );

  const mappedPRs = ((prs ?? []) as any[]).map((pr) => ({
    exerciseId: pr.exercise_id,
    exerciseName: pr.exercises?.name ?? "",
    recordType: pr.record_type,
    value: Number(pr.value),
  }));

  return {
    id: (session as any).id,
    startedAt: (session as any).started_at,
    endedAt: (session as any).ended_at,
    totalVolume: (session as any).total_volume,
    rating: (session as any).rating,
    ratingComment: (session as any).rating_comment ?? null,
    templateName: (session as any).workout_templates?.name ?? null,
    exercises,
    prs: mappedPRs,
  };
}

function dataToEditExercises(data: SessionData, distUnit: DistanceUnit): EditExercise[] {
  return data.exercises.map((ex) => ({
    id: ex.id,
    exerciseId: ex.exercise.id,
    name: ex.exercise.name,
    muscleGroup: ex.exercise.muscle_group,
    trackingType: ex.exercise.tracking_type ?? 'weight_reps',
    order: ex.order,
    sets: ex.sets.map((s) => ({
      id: s.id,
      weight: String(s.weight),
      reps: String(s.reps),
      durationSeconds: String(s.duration_seconds ?? ""),
      distance: s.distance != null ? metersToUnit(s.distance, distUnit).toFixed(3) : "",
      incline: String(s.incline ?? ""),
      isWarmup: s.is_warmup,
      toDelete: false,
    })),
    toDelete: false,
  }));
}

// ─── Component ───────────────────────────────────────────────────────────────

interface Props {
  sessionId: string | null;
  onClose: () => void;
  onDeleted?: (id: string) => void;
}

export function WorkoutDetailSheet({ sessionId, onClose, onDeleted }: Props) {
  const router = useRouter();
  const { distanceUnit } = useUserPreferences();
  const [data, setData] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(false);

  // Delete
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit
  const [isEditing, setIsEditing] = useState(false);
  const [editExercises, setEditExercises] = useState<EditExercise[]>([]);
  const [saving, setSaving] = useState(false);
  const [addExerciseOpen, setAddExerciseOpen] = useState(false);

  useEffect(() => {
    if (!sessionId) {
      setData(null);
      setIsEditing(false);
      return;
    }
    setLoading(true);
    fetchSessionData(sessionId).then((d) => {
      setData(d);
      setLoading(false);
    });
  }, [sessionId]);

  function enterEditMode() {
    if (!data) return;
    setEditExercises(dataToEditExercises(data, distanceUnit));
    setIsEditing(true);
  }

  function cancelEdit() {
    setIsEditing(false);
    setEditExercises([]);
  }

  // ── Delete ────────────────────────────────────────────────────────────────
  async function handleDelete() {
    if (!sessionId) return;
    setDeleting(true);
    const supabase = createClient();
    await supabase.from("workout_sessions").delete().eq("id", sessionId);
    setDeleting(false);
    setDeleteOpen(false);
    toast.success("Workout deleted");
    router.refresh();
    onDeleted?.(sessionId);
    onClose();
  }

  // ── Edit helpers ──────────────────────────────────────────────────────────
  function updateSet(exIdx: number, setIdx: number, patch: Partial<EditSet>) {
    setEditExercises((prev) =>
      prev.map((ex, ei) =>
        ei !== exIdx
          ? ex
          : { ...ex, sets: ex.sets.map((s, si) => (si !== setIdx ? s : { ...s, ...patch })) }
      )
    );
  }

  function removeSet(exIdx: number, setIdx: number) {
    setEditExercises((prev) =>
      prev.map((ex, ei) => {
        if (ei !== exIdx) return ex;
        const s = ex.sets[setIdx];
        if (s.id) {
          return { ...ex, sets: ex.sets.map((s, si) => (si === setIdx ? { ...s, toDelete: true } : s)) };
        }
        return { ...ex, sets: ex.sets.filter((_, si) => si !== setIdx) };
      })
    );
  }

  function addSet(exIdx: number) {
    setEditExercises((prev) =>
      prev.map((ex, ei) =>
        ei !== exIdx
          ? ex
          : { ...ex, sets: [...ex.sets, { id: null, weight: "0", reps: "0", durationSeconds: "", distance: "", incline: "", isWarmup: false, toDelete: false }] }
      )
    );
  }

  function removeExercise(exIdx: number) {
    setEditExercises((prev) =>
      prev.map((ex, ei) => (ei !== exIdx ? ex : { ...ex, toDelete: true }))
    );
  }

  function handleAddExercise(exercise: { id: string; name: string; muscle_group: string; equipment: string; tracking_type?: string }) {
    const order = editExercises.filter((e) => !e.toDelete).length;
    setEditExercises((prev) => [
      ...prev,
      {
        id: null,
        exerciseId: exercise.id,
        name: exercise.name,
        muscleGroup: exercise.muscle_group,
        trackingType: exercise.tracking_type ?? 'weight_reps',
        order,
        sets: [{ id: null, weight: "0", reps: "0", durationSeconds: "", distance: "", incline: "", isWarmup: false, toDelete: false }],
        toDelete: false,
      },
    ]);
    setAddExerciseOpen(false);
  }

  // ── Save ─────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (!sessionId) return;
    setSaving(true);
    const supabase = createClient();
    try {
      // 1. Delete exercises marked for deletion (cascades to their sets)
      const toDeleteSeIds = editExercises.filter((e) => e.toDelete && e.id).map((e) => e.id as string);
      if (toDeleteSeIds.length) {
        await supabase.from("session_exercises").delete().in("id", toDeleteSeIds);
      }

      // 2. Process remaining exercises
      for (const ex of editExercises.filter((e) => !e.toDelete)) {
        let seId = ex.id;

        // 2a. Insert new exercise if needed
        if (!seId) {
          const { data: newSe } = await supabase
            .from("session_exercises")
            .insert({ session_id: sessionId, exercise_id: ex.exerciseId, order: ex.order })
            .select("id")
            .single();
          if (!newSe) continue;
          seId = (newSe as any).id;
        }

        // 2b. Delete sets marked for deletion
        const toDeleteSetIds = ex.sets.filter((s) => s.toDelete && s.id).map((s) => s.id as string);
        if (toDeleteSetIds.length) {
          await supabase.from("sets").delete().in("id", toDeleteSetIds);
        }

        // 2c. Update existing sets
        const existingSets = ex.sets.filter((s) => !s.toDelete && s.id);
        await Promise.all(
          existingSets.map((s, i) =>
            supabase.from("sets").update({
              weight: parseFloat(s.weight) || 0,
              reps: parseInt(s.reps) || 0,
              duration_seconds: s.durationSeconds ? parseInt(s.durationSeconds) || null : null,
              distance: s.distance ? unitToMeters(parseFloat(s.distance), distanceUnit) || null : null,
              incline: s.incline ? parseFloat(s.incline) || null : null,
              is_warmup: s.isWarmup,
              set_number: i + 1,
            }).eq("id", s.id!)
          )
        );

        // 2d. Insert new sets
        const newSets = ex.sets.filter((s) => !s.toDelete && !s.id);
        if (newSets.length) {
          await supabase.from("sets").insert(
            newSets.map((s, i) => ({
              session_exercise_id: seId,
              set_number: existingSets.length + i + 1,
              weight: parseFloat(s.weight) || 0,
              reps: parseInt(s.reps) || 0,
              duration_seconds: s.durationSeconds ? parseInt(s.durationSeconds) || null : null,
              distance: s.distance ? unitToMeters(parseFloat(s.distance), distanceUnit) || null : null,
              incline: s.incline ? parseFloat(s.incline) || null : null,
              is_warmup: s.isWarmup,
            }))
          );
        }
      }

      // 3. Recalculate total volume
      const totalVolume = editExercises
        .filter((e) => !e.toDelete)
        .flatMap((e) => e.sets.filter((s) => !s.toDelete && !s.isWarmup))
        .reduce((sum, s) => sum + (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0), 0);
      await supabase.from("workout_sessions").update({ total_volume: totalVolume }).eq("id", sessionId);

      // 4. Refetch and exit edit mode
      const updated = await fetchSessionData(sessionId);
      setData(updated);
      setIsEditing(false);
      setSaving(false);
      toast.success("Workout updated");
      router.refresh();
    } catch {
      toast.error("Failed to save changes");
      setSaving(false);
    }
  }

  const prExerciseIds = new Set((data?.prs ?? []).map((p) => p.exerciseId));
  const visibleEditExercises = editExercises.filter((e) => !e.toDelete);

  return (
    <>
      <Sheet open={!!sessionId} onOpenChange={(open) => { if (!open && !isEditing) onClose(); }}>
        <SheetContent
          side="bottom"
          className="flex h-[92dvh] flex-col rounded-t-2xl p-0"
          showCloseButton={false}
        >
          {/* Header */}
          <SheetHeader className="shrink-0 border-b px-5 py-4">
            {isEditing ? (
              <div className="flex items-center justify-between">
                <button onClick={cancelEdit} className="text-sm text-muted-foreground hover:text-foreground">
                  Cancel
                </button>
                <SheetTitle className="text-base">Edit Workout</SheetTitle>
                <Button size="sm" onClick={handleSave} disabled={saving} className="h-8 px-3">
                  {saving ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span className="ml-1">{saving ? "Saving…" : "Save"}</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {loading ? (
                    <>
                      <div className="h-5 w-36 animate-pulse rounded-md bg-muted" />
                      <div className="mt-1.5 h-3.5 w-28 animate-pulse rounded-md bg-muted" />
                    </>
                  ) : (
                    <>
                      <SheetTitle className="text-left">
                        {data ? data.templateName ?? "Custom Workout" : "Workout"}
                      </SheetTitle>
                      {data && (
                        <p className="text-left text-sm text-muted-foreground">
                          {new Date(data.startedAt).toLocaleDateString(undefined, {
                            weekday: "long",
                            month: "long",
                            day: "numeric",
                          })}
                        </p>
                      )}
                    </>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {data && !loading && (
                    <>
                      <Button variant="ghost" size="icon-sm" onClick={enterEditMode} aria-label="Edit workout">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleteOpen(true)}
                        aria-label="Delete workout"
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </SheetHeader>

          {/* Content */}
          {loading ? (
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : !data ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              Failed to load workout
            </div>
          ) : isEditing ? (
            // ── Edit mode ───────────────────────────────────────────────────
            <div className="flex-1 overflow-y-auto p-4">
              <div className="space-y-3">
                {visibleEditExercises.map((ex) => {
                  const realExIdx = editExercises.indexOf(ex);
                  const visibleSets = ex.sets.filter((s) => !s.toDelete);
                  return (
                    <Card key={`${ex.id ?? ex.exerciseId}-${realExIdx}`}>
                      <CardContent className="p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div>
                            <p className="font-medium">{ex.name}</p>
                            <p className="text-xs capitalize text-muted-foreground">
                              {ex.muscleGroup.replace(/_/g, " ")}
                            </p>
                          </div>
                          <button
                            onClick={() => removeExercise(realExIdx)}
                            className="rounded-md p-1.5 text-destructive hover:bg-destructive/10"
                            aria-label="Remove exercise"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Column headers */}
                        <div className={`mb-1 grid gap-2 text-xs text-muted-foreground ${
                          ex.trackingType === 'duration'
                            ? 'grid-cols-[1.5rem_1fr_1.5rem]'
                            : ex.trackingType === 'cardio'
                            ? 'grid-cols-[1.5rem_1fr_1fr_1fr_1.5rem]'
                            : 'grid-cols-[1.5rem_1fr_1fr_1.5rem]'
                        }`}>
                          <span className="text-center">#</span>
                          {ex.trackingType === 'duration' ? (
                            <span className="text-center">Duration (sec)</span>
                          ) : ex.trackingType === 'cardio' ? (
                            <>
                              <span className="text-center">Duration (sec)</span>
                              <span className="text-center">Dist ({distanceUnit})</span>
                              <span className="text-center">Incline %</span>
                            </>
                          ) : (
                            <>
                              <span className="text-center">kg</span>
                              <span className="text-center">reps</span>
                            </>
                          )}
                          <span />
                        </div>

                        <div className="space-y-1.5">
                          {visibleSets.map((s, visIdx) => {
                            const realSetIdx = ex.sets.indexOf(s);
                            return (
                              <div
                                key={`${s.id ?? "new"}-${realSetIdx}`}
                                className={`grid items-center gap-2 ${
                                  ex.trackingType === 'duration'
                                    ? 'grid-cols-[1.5rem_1fr_1.5rem]'
                                    : ex.trackingType === 'cardio'
                                    ? 'grid-cols-[1.5rem_1fr_1fr_1fr_1.5rem]'
                                    : 'grid-cols-[1.5rem_1fr_1fr_1.5rem]'
                                }`}
                              >
                                <span className="text-center text-xs text-muted-foreground tabular-nums">
                                  {visIdx + 1}
                                </span>
                                {ex.trackingType === 'duration' ? (
                                  <Input
                                    type="number"
                                    inputMode="numeric"
                                    value={s.durationSeconds}
                                    placeholder="sec"
                                    onChange={(e) => updateSet(realExIdx, realSetIdx, { durationSeconds: e.target.value })}
                                    className="h-8 text-center text-sm"
                                  />
                                ) : ex.trackingType === 'cardio' ? (
                                  <>
                                    <Input
                                      type="number"
                                      inputMode="numeric"
                                      value={s.durationSeconds}
                                      placeholder="sec"
                                      onChange={(e) => updateSet(realExIdx, realSetIdx, { durationSeconds: e.target.value })}
                                      className="h-8 text-center text-sm"
                                    />
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      value={s.distance}
                                      placeholder="dist"
                                      onChange={(e) => updateSet(realExIdx, realSetIdx, { distance: e.target.value })}
                                      className="h-8 text-center text-sm"
                                    />
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      value={s.incline}
                                      placeholder="%"
                                      onChange={(e) => updateSet(realExIdx, realSetIdx, { incline: e.target.value })}
                                      className="h-8 text-center text-sm"
                                    />
                                  </>
                                ) : (
                                  <>
                                    <Input
                                      type="number"
                                      inputMode="decimal"
                                      value={s.weight}
                                      onChange={(e) => updateSet(realExIdx, realSetIdx, { weight: e.target.value })}
                                      className="h-8 text-center text-sm"
                                    />
                                    <Input
                                      type="number"
                                      inputMode="numeric"
                                      value={s.reps}
                                      onChange={(e) => updateSet(realExIdx, realSetIdx, { reps: e.target.value })}
                                      className="h-8 text-center text-sm"
                                    />
                                  </>
                                )}
                                <button
                                  onClick={() => removeSet(realExIdx, realSetIdx)}
                                  className="flex items-center justify-center rounded text-muted-foreground hover:text-destructive"
                                  aria-label="Remove set"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          onClick={() => addSet(realExIdx)}
                          className="mt-3 flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add set
                        </button>
                      </CardContent>
                    </Card>
                  );
                })}

                <AddExerciseSheet
                  open={addExerciseOpen}
                  onOpenChange={setAddExerciseOpen}
                  mode="swap"
                  onSelect={handleAddExercise}
                />
                <button
                  onClick={() => setAddExerciseOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <Plus className="h-4 w-4" />
                  Add exercise
                </button>
              </div>
            </div>
          ) : (
            // ── View mode ───────────────────────────────────────────────────
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div className="grid grid-cols-2 gap-3">
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <Clock className="h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Duration</p>
                      <p className="font-semibold">{formatDuration(data.startedAt, data.endedAt)}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <Weight className="h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Volume</p>
                      <p className="font-semibold">{formatVolume(data.totalVolume)}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {(data.rating || data.ratingComment) && (
                <Card>
                  <CardContent className="flex items-start gap-3 p-4">
                    <span className="mt-0.5 text-lg leading-none">
                      {data.rating ? RATING_EMOJI[data.rating] : "⭐"}
                    </span>
                    <div className="min-w-0 flex-1">
                      {data.rating && (
                        <p className="font-semibold">
                          {data.rating} / 5
                        </p>
                      )}
                      {data.ratingComment && (
                        <p className="mt-0.5 text-sm italic text-muted-foreground">
                          &ldquo;{data.ratingComment}&rdquo;
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {data.prs.length > 0 && (
                <Card className="border-amber-500/40 bg-amber-500/5 ring-1 ring-amber-500/30">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-amber-400">
                      <Trophy className="h-5 w-5" />
                      Personal Records
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {data.prs.map((pr, i) => (
                      <div key={i} className="flex items-center justify-between">
                        <div>
                          <span className="text-sm font-medium">{pr.exerciseName}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            {PR_LABELS[pr.recordType] ?? pr.recordType}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-amber-400">
                          {pr.recordType === "max_reps" ? `${pr.value} reps` : `${+Number(pr.value).toFixed(1)} kg`}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              <div className="space-y-2">
                {data.exercises.map((se) => {
                  const isDuration = se.exercise.tracking_type === 'duration';
                  const isCardio = se.exercise.tracking_type === 'cardio';
                  const best = (isDuration || isCardio) ? null : bestSet(se.sets);
                  const hasPR = prExerciseIds.has(se.exercise.id);
                  const workingSets = se.sets.filter((s) => !s.is_warmup);
                  const warmupCount = se.sets.filter((s) => s.is_warmup).length;
                  const totalDuration = (isDuration || isCardio)
                    ? workingSets.reduce((sum, s) => sum + (s.duration_seconds ?? 0), 0)
                    : 0;
                  const totalDistance = isCardio
                    ? workingSets.reduce((sum, s) => sum + (s.distance ?? 0), 0)
                    : 0;
                  const e1rm = best && best.reps > 1 && Number(best.weight) > 0
                    ? Math.round(Number(best.weight) * (1 + Number(best.reps) / 30))
                    : null;
                  return (
                    <div
                      key={se.id}
                      className={`rounded-xl p-4 ${
                        hasPR ? 'bg-amber-500/5 ring-1 ring-amber-500/30' : 'bg-muted dark:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold leading-tight">{se.exercise.name}</span>
                            {hasPR && <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${muscleColor(se.exercise.muscle_group)}`}>
                              {se.exercise.muscle_group.replace(/_/g, ' ')}
                            </span>
                            {warmupCount > 0 && (
                              <span className="text-xs text-muted-foreground/60">+{warmupCount} warmup</span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {isCardio ? (
                            <>
                              <p className="text-sm font-semibold tabular-nums">{formatSetDuration(totalDuration)}</p>
                              {totalDistance > 0 && <p className="text-xs text-muted-foreground">{formatDistance(totalDistance, distanceUnit)}</p>}
                            </>
                          ) : isDuration ? (
                            <p className="text-sm font-semibold tabular-nums">{formatSetDuration(totalDuration)}</p>
                          ) : e1rm ? (
                            <p className="text-sm text-muted-foreground tabular-nums">e1RM {e1rm} kg</p>
                          ) : (
                            <p className="text-sm text-muted-foreground tabular-nums">{workingSets.length} set{workingSets.length !== 1 ? 's' : ''}</p>
                          )}
                        </div>
                      </div>
                      {workingSets.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {workingSets.map((s, i) => (
                            <span
                              key={s.id}
                              className="rounded-lg bg-background/60 px-2.5 py-1 text-xs tabular-nums text-foreground/80"
                            >
                              <span className="mr-1 text-[10px] text-muted-foreground/40">{i + 1}</span>
                              {isCardio
                                ? [
                                    s.duration_seconds ? formatSetDuration(s.duration_seconds) : null,
                                    s.distance ? formatDistance(s.distance, distanceUnit) : null,
                                    s.incline ? `${s.incline}%` : null,
                                  ].filter(Boolean).join(' · ')
                                : isDuration
                                ? formatSetDuration(s.duration_seconds ?? 0)
                                : `${s.weight} kg × ${s.reps}${s.rir != null ? ` @${s.rir}` : ''}`}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete workout?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this workout and all its sets. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
