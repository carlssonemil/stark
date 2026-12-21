"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Loader } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSetDuration } from "@/lib/workout/next-set";
import { formatDistance } from "@/lib/utils";
import { useUserPreferences } from "@/contexts/user-preferences-context";

const PAGE_SIZE = 10;

type SessionSet = {
  weight: number;
  reps: number;
  rir: number | null;
  duration_seconds: number | null;
  distance: number | null;
  incline: number | null;
};

type HistorySession = {
  sessionId: string;
  date: string;
  sets: SessionSet[];
};

function calcE1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  return Math.round(weight * (1 + reps / 30));
}

interface Props {
  exerciseId: string;
  trackingType: string;
}

export function ExerciseHistory({ exerciseId, trackingType }: Props) {
  const [history, setHistory] = useState<HistorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { distanceUnit } = useUserPreferences();
  const isDuration = trackingType === "duration";
  const isCardio = trackingType === "cardio";

  const loadPage = useCallback(async (currentOffset: number, append: boolean) => {
    const supabase = createClient();
    const user = await getCurrentUser();
    if (!user) return;

    const { data: ses } = await supabase
      .from("session_exercises")
      .select("id, session_id, workout_sessions!inner(user_id, status, started_at)")
      .eq("exercise_id", exerciseId)
      .eq("workout_sessions.user_id", user.id)
      .eq("workout_sessions.status", "completed")
      // Not `referencedTable`: that only orders the embedded rows, not the parent rows.
      .order("workout_sessions(started_at)", { ascending: false })
      .range(currentOffset, currentOffset + PAGE_SIZE - 1);

    if (!ses?.length) {
      setHasMore(false);
      return;
    }

    if (ses.length < PAGE_SIZE) setHasMore(false);

    const results = await Promise.all(
      (ses as any[]).map(async (se) => {
        const { data: sets } = await supabase
          .from("sets")
          .select("weight, reps, rir, duration_seconds, distance, incline")
          .eq("session_exercise_id", se.id)
          .eq("is_warmup", false)
          .not("completed_at", "is", null)
          .order("set_number");

        return {
          sessionId: se.session_id as string,
          date: se.workout_sessions.started_at as string,
          sets: (sets ?? []) as SessionSet[],
        };
      })
    );

    const nonEmpty = results.filter((r) => r.sets.length > 0);
    setHistory((prev) => append ? [...prev, ...nonEmpty] : nonEmpty);
    setOffset(currentOffset + ses.length);
  }, [exerciseId]);

  // Initial load
  useEffect(() => {
    setHistory([]);
    setOffset(0);
    setHasMore(true);
    setLoading(true);
    loadPage(0, false).finally(() => setLoading(false));
  }, [exerciseId]);

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && !loading) {
          setLoadingMore(true);
          loadPage(offset, true).finally(() => setLoadingMore(false));
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loading, offset, loadPage]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          History
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {loading && (
          <div className="flex items-center justify-center py-8">
            <Loader className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && history.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No workout history yet
          </p>
        )}

        {!loading && history.length > 0 && (
          <div className="space-y-5">
            {history.map((session) => {
              const d = new Date(session.date);
              const isCurrentYear = d.getFullYear() === new Date().getFullYear();
              const date = d.toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                ...(!isCurrentYear && { year: "numeric" }),
              });
              const maxE1RM =
                !isDuration && !isCardio
                  ? Math.max(...session.sets.map((s) => calcE1rm(s.weight, s.reps)))
                  : 0;
              const totalDuration =
                isDuration || isCardio
                  ? session.sets.reduce((sum, s) => sum + (s.duration_seconds ?? 0), 0)
                  : 0;
              const totalDistance = isCardio
                ? session.sets.reduce((sum, s) => sum + (s.distance ?? 0), 0)
                : 0;

              return (
                <div key={session.sessionId} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{date}</p>
                    {!isDuration && !isCardio && maxE1RM > 0 && (
                      <p className="text-xs text-muted-foreground">e1RM {maxE1RM} kg</p>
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
                                {s.weight} kg × {s.reps} reps
                                {s.rir !== null && (
                                  <span className="ml-1 text-xs text-muted-foreground/60">
                                    @{s.rir} RIR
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

            {/* Sentinel for infinite scroll */}
            <div ref={sentinelRef} className="h-1" />

            {loadingMore && (
              <div className="flex items-center justify-center py-2">
                <Loader className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            )}

            {!hasMore && history.length >= PAGE_SIZE && (
              <p className="text-center text-xs text-muted-foreground/40">All sessions loaded</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
