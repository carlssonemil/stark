"use client";

import { useRouter } from "next/navigation";
import { Trophy, Clock, Weight, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PRResult } from "@/lib/workout/detect-prs";

type SessionInfo = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  totalVolume: number | null;
  rating: number | null;
};

type SetInfo = {
  id: string;
  weight: number;
  reps: number;
  rir: number | null;
  is_warmup: boolean;
  set_number: number;
};

type ExerciseInfo = {
  id: string;
  order: number;
  exercise: { id: string; name: string; muscle_group: string };
  sets: SetInfo[];
};

type Props = {
  session: SessionInfo;
  exercises: ExerciseInfo[];
  newPRs: PRResult[];
};

const PR_LABELS: Record<PRResult["recordType"], string> = {
  max_weight: "Max Weight",
  max_reps: "Max Reps",
  max_volume: "Max Volume",
  max_e1rm: "Best e1RM",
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

export function SummaryClient({ session, exercises, newPRs }: Props) {
  const router = useRouter();
  const prExerciseIds = new Set(newPRs.map((pr) => pr.exerciseId));

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card px-6 py-5">
        <h1 className="text-2xl font-bold">Workout Complete</h1>
        <p className="text-sm text-muted-foreground">
          {new Date(session.startedAt).toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Stats row */}
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <Clock className="h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Duration</p>
                <p className="font-semibold">
                  {formatDuration(session.startedAt, session.endedAt)}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <Weight className="h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Volume</p>
                <p className="font-semibold">
                  {formatVolume(session.totalVolume)}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* New PRs banner */}
        {newPRs.length > 0 && (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-amber-400">
                <Trophy className="h-5 w-5" />
                New Personal Records!
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {newPRs.map((pr, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-medium">
                      {pr.exerciseName}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {PR_LABELS[pr.recordType]}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-amber-400">
                    {pr.recordType === "max_reps"
                      ? `${pr.value} reps`
                      : `${+Number(pr.value).toFixed(1)} kg`}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Exercise breakdown */}
        <div className="space-y-3">
          {exercises.map((se) => {
            const best = bestSet(se.sets);
            const hasPR = prExerciseIds.has(se.exercise.id);
            const workingSets = se.sets.filter((s) => !s.is_warmup);

            return (
              <Card
                key={se.id}
                className={hasPR ? "border-amber-500/40" : undefined}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">
                          {se.exercise.name}
                        </span>
                        {hasPR && (
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground capitalize">
                        {se.exercise.muscle_group.replace(/_/g, " ")}
                      </p>
                    </div>
                    <span className="ml-2 shrink-0 text-sm text-muted-foreground">
                      {workingSets.length} set{workingSets.length !== 1 ? "s" : ""}
                    </span>
                  </div>

                  {best && (
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      Best set:{" "}
                      <span className="font-medium text-foreground">
                        {best.weight}
                        {" kg × "}
                        {best.reps} reps
                      </span>
                      {best.reps > 1 && Number(best.weight) > 0 && (
                        <span className="ml-1.5 text-xs">
                          (e1RM:{" "}
                          {(
                            Number(best.weight) *
                            (1 + Number(best.reps) / 30)
                          ).toFixed(1)}{" "}
                          kg)
                        </span>
                      )}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-border bg-card p-4">
        <Button
          className="w-full"
          size="lg"
          onClick={() => { router.refresh(); router.push("/"); }}
        >
          Done
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
