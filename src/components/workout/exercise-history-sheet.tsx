"use client";

import { useEffect, useRef, useState } from "react";
import { Loader } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { formatSetDuration } from "@/lib/workout/next-set";
import { formatDistance } from "@/lib/utils";
import { useUserPreferences } from "@/contexts/user-preferences-context";

const PAGE_SIZE = 5;

type HistorySet = {
  weight: number;
  reps: number;
  rir: number | null;
  duration_seconds: number | null;
  distance: number | null;
  incline: number | null;
};

type SessionHistory = {
  date: string;
  trackingType: string;
  sets: HistorySet[];
};

function e1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  return Math.round(weight * (1 + reps / 30));
}

function formatDate(dateStr: string, currentYear: number): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== currentYear ? { year: "numeric" } : {}),
  });
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exerciseId: string;
  exerciseName: string;
};

export function ExerciseHistorySheet({
  open,
  onOpenChange,
  exerciseId,
  exerciseName,
}: Props) {
  const [history, setHistory] = useState<SessionHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const offsetRef = useRef(0);
  const trackingTypeRef = useRef("weight_reps");
  const { distanceUnit, weightUnit } = useUserPreferences();
  const currentYear = new Date().getFullYear();

  async function fetchPage(offset: number): Promise<{ results: SessionHistory[]; fetched: number; hasMore: boolean }> {
    const supabase = createClient();
    const user = await getCurrentUser();
    if (!user) return { results: [], fetched: 0, hasMore: false };

    // Query from workout_sessions so .order() applies to the primary table
    // and reliably returns sessions newest-first.
    const { data: sessions } = await supabase
      .from("workout_sessions")
      .select("id, started_at, session_exercises!inner(id)")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .eq("session_exercises.exercise_id", exerciseId)
      .order("started_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);

    if (!sessions?.length) return { results: [], fetched: 0, hasMore: false };

    const results = await Promise.all(
      (sessions as any[]).map(async (ws) => {
        const sessionExerciseId = ws.session_exercises[0]?.id;
        const { data: sets } = await supabase
          .from("sets")
          .select("weight, reps, rir, duration_seconds, distance, incline")
          .eq("session_exercise_id", sessionExerciseId)
          .eq("is_warmup", false)
          .not("completed_at", "is", null)
          .order("set_number");
        return {
          date: ws.started_at as string,
          trackingType: trackingTypeRef.current,
          sets: (sets ?? []) as HistorySet[],
        };
      })
    );

    const nonEmpty = results.filter((r) => r.sets.length > 0);
    return { results: nonEmpty, fetched: sessions.length, hasMore: sessions.length === PAGE_SIZE };
  }

  useEffect(() => {
    if (!open) return;

    offsetRef.current = 0;
    trackingTypeRef.current = "weight_reps";
    setHistory([]);
    setHasMore(false);
    setLoading(true);
    let cancelled = false;

    async function init() {
      const supabase = createClient();
      const { data: exData } = await supabase
        .from("exercises")
        .select("tracking_type")
        .eq("id", exerciseId)
        .single();
      trackingTypeRef.current = (exData as any)?.tracking_type ?? "weight_reps";

      const { results, fetched, hasMore } = await fetchPage(0);
      if (cancelled) return;
      setHasMore(hasMore);
      offsetRef.current = fetched;
      setHistory(results);
      setLoading(false);
    }

    init();
    return () => { cancelled = true; };
  }, [open, exerciseId]);

  async function handleLoadMore() {
    setLoadingMore(true);
    const { results, fetched, hasMore } = await fetchPage(offsetRef.current);
    offsetRef.current += fetched;
    setHasMore(hasMore);
    setHistory((prev) => [...prev, ...results]);
    setLoadingMore(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[72vh] overflow-y-auto rounded-t-2xl">
        <SheetHeader className="mb-4">
          <SheetTitle>{exerciseName}</SheetTitle>
        </SheetHeader>

        <div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : history.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No workout history yet
          </p>
        ) : (
          <div className="space-y-5 pb-4">
            {history.map((session, i) => {
              const isDuration = session.trackingType === "duration";
              const isCardio = session.trackingType === "cardio";
              const maxE1RM =
                isDuration || isCardio
                  ? 0
                  : Math.max(0, ...session.sets.map((s) => e1rm(s.weight, s.reps)));
              const totalDuration =
                isDuration || isCardio
                  ? session.sets.reduce((sum, s) => sum + (s.duration_seconds ?? 0), 0)
                  : 0;
              const totalDistance = isCardio
                ? session.sets.reduce((sum, s) => sum + (s.distance ?? 0), 0)
                : 0;
              return (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">
                      {formatDate(session.date, currentYear)}
                    </p>
                    {!isDuration && !isCardio && maxE1RM > 0 && (
                      <p className="text-xs text-muted-foreground">
                        e1RM ≈ {maxE1RM} {weightUnit}
                      </p>
                    )}
                    {(isDuration || isCardio) && totalDuration > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {isCardio && totalDistance > 0
                          ? `${formatSetDuration(totalDuration)} · ${formatDistance(totalDistance, distanceUnit)}`
                          : formatSetDuration(totalDuration)}
                      </p>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {session.sets.map((s, j) => (
                      <div
                        key={j}
                        className="flex items-center gap-3 text-sm text-muted-foreground"
                      >
                        <span className="w-4 text-center text-xs font-medium text-foreground/40">
                          {j + 1}
                        </span>
                        <span>
                          {isCardio
                            ? [
                                s.duration_seconds
                                  ? formatSetDuration(s.duration_seconds)
                                  : null,
                                s.distance
                                  ? formatDistance(s.distance, distanceUnit)
                                  : null,
                                s.incline ? `${s.incline}%` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : isDuration
                            ? formatSetDuration(s.duration_seconds ?? 0)
                            : (
                              <>
                                {s.weight} {weightUnit} × {s.reps} reps
                                {s.rir !== null && (
                                  <span className="ml-1 text-xs text-muted-foreground/60">
                                    @ RIR {s.rir}
                                  </span>
                                )}
                              </>
                            )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <div className="flex items-center justify-center pt-2 pb-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? <Loader className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {loadingMore ? "Loading…" : "Load more"}
                </Button>
              </div>
            )}
          </div>
        )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
