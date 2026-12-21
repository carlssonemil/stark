import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { HistoryClient } from "./history-client";

export const metadata = { title: "History | Stark" };

type RawSession = {
  id: string;
  started_at: string;
  ended_at: string | null;
  total_volume: number | null;
  rating: number | null;
  rating_comment: string | null;
  workout_templates: { name: string } | null;
  session_exercises: Array<{
    exercises: { name: string; muscle_group: string } | null;
  }>;
};

export type HistorySession = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  totalVolume: number | null;
  rating: number | null;
  ratingComment: string | null;
  templateName: string | null;
  muscles: string[];
  durationMinutes: number | null;
  prCount: number;
};

export type ConsistencyStats = {
  currentStreak: number;
  longestStreak: number;
  mostActiveDay: string | null;
};

function getMondayKey(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().split("T")[0];
}

function computeConsistency(dates: string[]): ConsistencyStats {
  if (dates.length === 0) return { currentStreak: 0, longestStreak: 0, mostActiveDay: null };

  const weekSet = new Set<string>(dates.map((d) => getMondayKey(new Date(d))));
  const weeks = [...weekSet].sort();

  let longestStreak = 0;
  let tempStreak = 0;
  let prevMs: number | null = null;
  for (const key of weeks) {
    const ms = new Date(key).getTime();
    if (prevMs !== null && ms - prevMs === 7 * 24 * 60 * 60 * 1000) {
      tempStreak++;
    } else {
      tempStreak = 1;
    }
    longestStreak = Math.max(longestStreak, tempStreak);
    prevMs = ms;
  }

  const currentWeekKey = getMondayKey(new Date());
  const startKey = weekSet.has(currentWeekKey)
    ? currentWeekKey
    : getMondayKey(new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000));

  let currentStreak = 0;
  const checkDate = new Date(startKey);
  while (weekSet.has(checkDate.toISOString().split("T")[0])) {
    currentStreak++;
    checkDate.setDate(checkDate.getDate() - 7);
  }

  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const counts = new Array(7).fill(0);
  for (const d of dates) counts[new Date(d).getDay()]++;
  const maxCount = Math.max(...counts);
  const mostActiveDay = maxCount === 0 ? null : DAY_NAMES[counts.indexOf(maxCount)];

  return { currentStreak, longestStreak, mostActiveDay };
}

export default async function HistoryPage() {
  const db = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const [{ data }, { data: prRows }] = await Promise.all([
    db
      .from("workout_sessions")
      .select(
        `id, started_at, ended_at, total_volume, rating, rating_comment,
         workout_templates(name),
         session_exercises(exercises(name, muscle_group))`
      )
      .eq("user_id", user.id)
      .eq("status", "completed")
      .order("started_at", { ascending: false })
      .limit(1000)
      .throwOnError(),

    // Separate query: count PRs per session via set → session_exercise → session
    db
      .from("personal_records")
      .select("sets!inner(session_exercises!inner(session_id))")
      .eq("user_id", user.id)
      .throwOnError(),
  ]);

  // Build a map of session_id → PR count
  const prCountMap = new Map<string, number>();
  for (const pr of (prRows ?? []) as any[]) {
    const sessionId = pr.sets?.session_exercises?.session_id;
    if (sessionId) prCountMap.set(sessionId, (prCountMap.get(sessionId) ?? 0) + 1);
  }

  const sessions: HistorySession[] = ((data ?? []) as unknown as RawSession[]).map((s) => {
    const muscles = Array.from(
      new Set(
        s.session_exercises
          .map((se) => se.exercises?.muscle_group)
          .filter(Boolean) as string[]
      )
    );
    const durationMinutes =
      s.ended_at
        ? Math.round(
            (new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) /
              60_000
          )
        : null;

    return {
      id: s.id,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      totalVolume: s.total_volume,
      rating: s.rating,
      ratingComment: s.rating_comment,
      templateName: (s.workout_templates as any)?.name ?? null,
      muscles,
      durationMinutes,
      prCount: prCountMap.get(s.id) ?? 0,
    };
  });

  const consistency = computeConsistency(sessions.map((s) => s.startedAt));

  return <HistoryClient sessions={sessions} consistency={consistency} />;
}
