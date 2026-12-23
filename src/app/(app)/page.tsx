import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { NeonPostgrestClient } from "@neon/postgrest-js";
import { HomeRefresher } from "@/components/home-refresher";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey, dayStart, weekDays } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { fetchAll } from "@/lib/db/fetch-all";
import { formatMinutes, formatWeight } from "@/lib/format";
import { activeText, doneText, homeState, listStart, startedAgo, type CompletedSession, type ScheduleDay } from "@/lib/home";
import { PREFERENCE_COLUMNS, readPreferences } from "@/lib/preferences";
import { getTimeZone } from "@/lib/time-zone";
import type { WeightUnit } from "@/lib/utils";
import { closeText } from "@/lib/workout/achievements";
import { getSessionRecords } from "@/lib/workout/detect-prs";
import { fetchWorkout, workingSetsOf, workoutSeconds } from "@/lib/workout/fetch-workout";
import { loadAchievementWorkouts } from "@/lib/workout/load-achievements";
import { exerciseFromRow, SESSION_EXERCISE_COLUMNS } from "@/lib/workout/session-row";
import { fetchComparison, newBests } from "@/lib/workout/summary";
import { HomeView } from "./home-view";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ discarded?: string }> }) {
  const { discarded } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const db = await createClient();
  const timeZone = await getTimeZone();
  const now = new Date();
  const today = dayKey(now, timeZone);
  const [monday] = weekDays(today);

  const [{ data: open }, { data: finished }, { data: scheduled }, { data: templates }, { data: profile }] = await Promise.all([
    db
      .from("workout_sessions")
      .select(`id, started_at, workout_templates(name), session_exercises(${SESSION_EXERCISE_COLUMNS})`)
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .throwOnError(),
    db
      .from("workout_sessions")
      .select("id, started_at, ended_at, total_volume, workout_templates(name)")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .gte("started_at", dayStart(monday, timeZone).toISOString())
      .order("started_at", { ascending: false })
      .throwOnError(),
    db
      .from("weekly_schedule")
      .select(
        "day_of_week, workout_templates(id, name, template_exercises(exercise_id, order, superset_group, target_sets, exercises(name)))",
      )
      .eq("user_id", user.id)
      .throwOnError(),
    db.from("workout_templates").select("id").eq("user_id", user.id).limit(1).throwOnError(),
    db.from("profiles").select(PREFERENCE_COLUMNS).eq("id", user.id).maybeSingle().throwOnError(),
  ]);

  const nameOf = (template: unknown) => (template as { name: string } | null)?.name ?? null;
  const units = readPreferences(profile);
  const latest = finished.find((s) => dayKey(s.started_at, timeZone) === today);

  const state = homeState({
    today,
    // Discarding can reach this page before the workout is gone from the cache.
    active:
      open && open.id !== discarded
        ? {
            id: open.id,
            name: nameOf(open.workout_templates),
            startedAt: open.started_at,
            exercises: open.session_exercises.map(exerciseFromRow).toSorted((a, b) => a.order - b.order),
          }
        : null,
    completedToday: latest
      ? {
          id: latest.id,
          name: nameOf(latest.workout_templates),
          startedAt: latest.started_at,
          endedAt: latest.ended_at,
          volume: Number(latest.total_volume ?? 0),
        }
      : null,
    schedule: scheduled.map((row): ScheduleDay => {
      const template = row.workout_templates as unknown as {
        id: string;
        name: string;
        template_exercises: {
          exercise_id: string; order: number; superset_group: number | null; target_sets: number | null;
          exercises: { name: string } | null;
        }[];
      };
      return {
        weekday: row.day_of_week,
        template: {
          id: template.id,
          name: template.name,
          exercises: template.template_exercises
            .toSorted((a, b) => a.order - b.order)
            .map((te) => ({
              exerciseId: te.exercise_id, name: te.exercises?.name ?? "", supersetGroup: te.superset_group, sets: te.target_sets ?? 3,
            })),
        },
      };
    }),
    sessionDays: finished.map((s) => dayKey(s.started_at, timeZone)),
    templateCount: templates.length,
  });

  let detail = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone });
  let text: React.ReactNode;
  if (state.kind === "active") {
    detail = startedAgo(state.session.startedAt, now);
    text = activeText(state.session.exercises, units);
  }
  if (state.kind === "planned") {
    const { exercises } = state.template;
    text = (
      <>
        {listStart(exercises.map((e) => e.name))}
        <Suspense fallback={null}>
          <CloseText
            exerciseIds={exercises.map((e) => e.exerciseId)}
            unit={units.weightUnit}
            userId={user.id}
            timeZone={timeZone}
            today={today}
            db={db}
          />
        </Suspense>
      </>
    );
  }
  if (state.kind === "done") {
    const { session } = state;
    detail = [session.name ?? "Workout", session.endedAt && formatMinutes(workoutSeconds(session))].filter(Boolean).join(", ");
    const lifted = session.volume > 0 ? `You lifted ${formatWeight(Math.round(session.volume), units.weightUnit)}` : "";
    text = (
      <Suspense fallback={lifted ? `${lifted}.` : "\u00a0"}>
        <DoneText session={session} lifted={lifted} userId={user.id} timeZone={timeZone} today={today} db={db} />
      </Suspense>
    );
  }

  return (
    <>
      <HomeRefresher />
      <HomeView state={state} detail={detail} text={text} />
    </>
  );
}

/** An achievement that today's workout could earn. Most days there's nothing to say. */
async function CloseText({ exerciseIds, unit, userId, timeZone, today, db }: {
  exerciseIds: string[];
  unit: WeightUnit;
  userId: string;
  timeZone: string;
  today: string;
  db: NeonPostgrestClient;
}) {
  const workouts = await loadAchievementWorkouts(db, userId, timeZone, exerciseIds).catch(() => []);
  const text = closeText(workouts, exerciseIds, unit, today);
  return text && ` ${text}`;
}

/** Finding new bests and the streak takes a few more queries, which the page doesn't wait for. */
async function DoneText({ session, lifted, userId, timeZone, today, db }: {
  session: CompletedSession;
  lifted: string;
  userId: string;
  timeZone: string;
  today: string;
  db: NeonPostgrestClient;
}) {
  const [[workout, records], days] = await Promise.all([
    Promise.all([
      fetchWorkout(session.id, userId, db),
      getSessionRecords(session.id, userId, db),
    ]).catch(() => [null, []] as const),
    loadTrainingDays(db, userId, timeZone).catch(() => []),
  ]);
  if (!workout) return lifted ? `${lifted}.` : null;
  const ids = [...new Set(records.map((r) => r.exerciseId))];
  const comparison = ids.length > 0 ? await fetchComparison(workout, ids, userId, db).catch(() => null) : null;
  const [best] = comparison ? newBests(workout, [...records], comparison.earlier) : [];
  const count = workingSetsOf(workout).length;
  const start = lifted || `You finished ${count} ${count === 1 ? "set" : "sets"}`;
  return doneText({ start, best: best?.exerciseName, days, today });
}

/** Every day with a finished workout. */
async function loadTrainingDays(db: NeonPostgrestClient, userId: string, timeZone: string): Promise<string[]> {
  const rows = await fetchAll<{ started_at: string }>((from, to) =>
    db
      .from("workout_sessions")
      .select("started_at")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("started_at")
      .order("id")
      .range(from, to),
  );
  return rows.map((row) => dayKey(row.started_at, timeZone));
}
