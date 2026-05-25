import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { StartWorkoutButton } from "@/components/workout/start-workout-button";
import { TodayWorkoutCard } from "@/components/workout/today-workout-card";
import { ResumeWorkoutBanner } from "@/components/workout/resume-workout-banner";
import { HomeRefresher } from "@/components/home-refresher";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ discarded?: string }>;
}) {
  const { discarded } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let firstName = "there";
  if (user) {
    const { data: profile } = await supabase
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

  if (user) {
    const [{ data: orphan }, { data: schedule }] = await Promise.all([
      supabase
        .from("workout_sessions")
        .select("id, started_at")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("weekly_schedule")
        .select(
          "template_id, workout_templates(id, name, template_exercises(order, exercises(name, muscle_group)))"
        )
        .eq("user_id", user.id)
        .eq("day_of_week", todayDow)
        .single(),
    ]);

    if (orphan && orphan.id !== discarded) activeSession = orphan;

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

      {todayTemplate ? (
        <TodayWorkoutCard
          templateId={todayTemplate.id}
          templateName={todayTemplate.name}
          exercises={todayTemplate.exercises}
        />
      ) : null}

      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
          <div className="space-y-1">
            <p className="font-semibold">
              {todayTemplate ? "Or start a different workout" : "Ready to train?"}
            </p>
            <p className="text-sm text-muted-foreground">
              Start a blank session or choose a template
            </p>
          </div>
          <StartWorkoutButton variant={todayTemplate ? "outline" : "default"} />
        </CardContent>
      </Card>
    </div>
  );
}
