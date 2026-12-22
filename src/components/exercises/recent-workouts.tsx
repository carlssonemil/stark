"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Group, Row } from "@/components/stark/group";
import { ExerciseRows } from "@/components/workout/workout-details";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { dayKey, relativeDay } from "@/lib/dates";
import { createClient } from "@/lib/db/client";
import { DETAIL_COLUMNS, detailFromRow, type WorkoutDetailExercise } from "@/lib/workout/fetch-workout";

const PAGE_SIZE = 5;

type Recent = { startedAt: string; exercise: WorkoutDetailExercise };

async function fetchRecent(exerciseId: string, from: number): Promise<{ workouts: Recent[]; more: boolean }> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't load workouts without a login");
  const { data } = await createClient()
    .from("session_exercises")
    // Only those where you finished something
    .select(`${DETAIL_COLUMNS}, workout_sessions!inner(started_at), done:sets!inner(id)`)
    .eq("exercise_id", exerciseId)
    .eq("workout_sessions.user_id", user.id)
    .eq("workout_sessions.status", "completed")
    .not("done.completed_at", "is", null)
    .order("workout_sessions(started_at)", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE)
    .throwOnError();
  return {
    workouts: data.slice(0, PAGE_SIZE).map((row) => ({
      startedAt: (row.workout_sessions as unknown as { started_at: string }).started_at,
      exercise: detailFromRow(row),
    })),
    more: data.length > PAGE_SIZE,
  };
}

const withCapital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The last times you did an exercise, newest first. */
export function RecentWorkouts({ exerciseId }: { exerciseId: string }) {
  const [workouts, setWorkouts] = useState<Recent[]>([]);
  const [more, setMore] = useState(true);
  const [state, setState] = useState<"loading" | "failed" | "idle">("loading");
  /** How many workouts to skip. A new object asks for them again. */
  const [request, setRequest] = useState({ from: 0 });

  useEffect(() => {
    let ignore = false;
    fetchRecent(exerciseId, request.from).then(
      (page) => {
        if (ignore) return;
        setWorkouts((before) => [...before.slice(0, request.from), ...page.workouts]);
        setMore(page.more);
        setState("idle");
      },
      () => !ignore && setState("failed"),
    );
    return () => {
      ignore = true;
    };
  }, [exerciseId, request]);

  const load = () => {
    setState("loading");
    setRequest({ from: workouts.length });
  };

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dayKey(new Date(), zone);
  if (state === "loading" && workouts.length === 0)
    return (
      <div role="status" aria-label="Loading workouts" className="h-[162px] animate-pulse rounded-[20px] bg-card motion-reduce:animate-none" />
    );
  if (state === "idle" && workouts.length === 0)
    return <p className="px-1 text-muted-foreground">You haven&apos;t done this one before.</p>;

  return (
    <>
      {state === "failed" && (
        <p role="alert" className="mx-1 mb-2.5 text-muted-foreground">
          Couldn&apos;t load your workouts. Check your connection.
        </p>
      )}
      <Group>
        {workouts.map(({ startedAt, exercise }) => (
          <ExerciseRows
            key={exercise.id}
            exercise={exercise}
            label={withCapital(relativeDay(dayKey(startedAt, zone), today).replace("on ", ""))}
          />
        ))}
        {state === "failed" ? (
          <Row label="Try again" onClick={load} />
        ) : (
          more && (
            <Row
              label={<span className="font-medium">Show older</span>}
              disabled={state === "loading"}
              onClick={load}
              trailing={state === "loading" ? <Loader2 aria-hidden className="size-5 animate-spin motion-reduce:animate-none" /> : null}
            />
          )
        )}
      </Group>
    </>
  );
}
