import { Dumbbell } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from "@/components/ui/empty";
import { StartWorkoutButton } from "@/components/workout/start-workout-button";
import { TodayWorkoutCard } from "@/components/workout/today-workout-card";
import { TodayWorkoutSummaryCard } from "@/components/workout/today-workout-summary-card";
import { ResumeWorkoutBanner } from "@/components/workout/resume-workout-banner";
import { HomeRefresher } from "@/components/home-refresher";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ discarded?: string }>;
}) {
  const { discarded } = await searchParams;
  const db = await createClient();
  const user = await getCurrentUser();

  let firstName = "there";
  if (user) {
    const { data: profile } = await db
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .single();
    if (profile?.display_name) {
      firstName = profile.display_name.split(" ")[0];
    }
  }

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  // Fetch today's scheduled template (0=Sun … 6=Sat, matching JS Date.getDay())
  const todayDow = new Date().getDay();
  let todayTemplate: {
    id: string;
    name: string;
    exercises: Array<{ name: string; muscleGroup: string }>;
  } | null = null;

  let activeSession: { id: string; started_at: string } | null = null;
  let completedToday: {
    id: string;
    startedAt: string;
    endedAt: string | null;
    totalVolume: number | null;
    rating: number | null;
    templateName: string | null;
    exerciseCount: number;
    prItems: Array<{ exerciseName: string; recordType: string; value: number }>;
  } | null = null;

  if (user) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [{ data: orphan }, { data: schedule }, { data: doneToday }, { data: todayPRs }] =
      await Promise.all([
        db
          .from("workout_sessions")
          .select("id, started_at")
          .eq("user_id", user.id)
          .eq("status", "active")
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle()
          .throwOnError(),
        db
          .from("weekly_schedule")
          .select(
            "template_id, workout_templates(id, name, template_exercises(order, exercises(name, muscle_group)))"
          )
          .eq("user_id", user.id)
          .eq("day_of_week", todayDow)
          .maybeSingle()
          .throwOnError(),
        db
          .from("workout_sessions")
          .select(
            "id, started_at, ended_at, total_volume, rating, workout_templates(name), session_exercises(id)"
          )
          .eq("user_id", user.id)
          .eq("status", "completed")
          .gte("started_at", todayStart.toISOString())
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle()
          .throwOnError(),
        db
          .from("personal_records")
          .select("exercise_id, record_type, value, exercises(name)")
          .eq("user_id", user.id)
          .gte("achieved_at", todayStart.toISOString())
          .throwOnError(),
      ]);

    if (orphan && orphan.id !== discarded) activeSession = orphan;

    if (doneToday) {
      const prItems = ((todayPRs ?? []) as any[])
        .map((pr) => ({
          exerciseName: pr.exercises?.name as string,
          recordType: pr.record_type as string,
          value: pr.value as number,
        }))
        .filter((pr) => pr.exerciseName);

      completedToday = {
        id: doneToday.id,
        startedAt: doneToday.started_at,
        endedAt: doneToday.ended_at,
        totalVolume: doneToday.total_volume,
        rating: doneToday.rating,
        templateName: (doneToday.workout_templates as any)?.name ?? null,
        exerciseCount: ((doneToday.session_exercises as any[]) ?? []).length,
        prItems,
      };
    }

    if (schedule) {
      const wt = schedule.workout_templates as any;
      if (wt) {
        const exercises = ((wt.template_exercises ?? []) as any[])
          .sort((a: any, b: any) => a.order - b.order)
          .map((te: any) => ({
            name: te.exercises?.name ?? "",
            muscleGroup: te.exercises?.muscle_group ?? "",
          }));

        todayTemplate = {
          id: wt.id,
          name: wt.name,
          exercises,
        };
      }
    }
  }

  return (
    <div className="space-y-4 p-4 pt-6">
      <HomeRefresher />
      <header>
        <p className="text-sm text-muted-foreground">{today}</p>
        <h1 className="text-2xl font-bold">Hey, {firstName} 👋</h1>
      </header>

      {activeSession ? (
        <ResumeWorkoutBanner
          sessionId={activeSession.id}
          startedAt={activeSession.started_at}
        />
      ) : null}

      {completedToday ? (
        <>
          <TodayWorkoutSummaryCard
            sessionId={completedToday.id}
            startedAt={completedToday.startedAt}
            endedAt={completedToday.endedAt}
            totalVolume={completedToday.totalVolume}
            rating={completedToday.rating}
            templateName={completedToday.templateName}
            exerciseCount={completedToday.exerciseCount}
            prItems={completedToday.prItems}
          />
          <div className="space-y-2 pt-1">
            <p className="text-center text-xs text-muted-foreground">Want another session?</p>
            <StartWorkoutButton variant="outline" />
          </div>
        </>
      ) : (
        <>
          {todayTemplate ? (
            <TodayWorkoutCard
              templateId={todayTemplate.id}
              templateName={todayTemplate.name}
              exercises={todayTemplate.exercises}
            />
          ) : null}

          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Dumbbell />
              </EmptyMedia>
              <EmptyTitle>
                {todayTemplate ? "Or start a different workout" : "Ready to train?"}
              </EmptyTitle>
              <EmptyDescription>Start a blank session or choose a template</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <StartWorkoutButton variant={todayTemplate ? "outline" : "default"} />
            </EmptyContent>
          </Empty>
        </>
      )}
    </div>
  );
}
