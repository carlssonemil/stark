"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useChartColors } from "@/lib/use-chart-colors";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { SessionSummary, PREntry, ExerciseOption } from "./page";

// ─── chart theme ─────────────────────────────────────────────────── (see useChartColors)

const MUSCLE_COLORS: Record<string, string> = {
  chest: "#f87171",
  back: "#60a5fa",
  shoulders: "#fbbf24",
  legs: "#a78bfa",
  hamstrings: "#a78bfa",
  glutes: "#f472b6",
  calves: "#fb923c",
  biceps: "#22d3ee",
  triceps: "#2dd4bf",
  core: "#4ade80",
};

const PR_LABELS: Record<string, string> = {
  max_weight: "Max Weight",
  max_reps: "Max Reps",
  max_volume: "Max Volume",
  max_e1rm: "Best e1RM",
};

type Range = "7" | "30" | "180" | "all";

function FitText({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.fontSize = "";
    while (el.scrollWidth > el.clientWidth && parseFloat(getComputedStyle(el).fontSize) > 10) {
      el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) - 0.5}px`;
    }
  });
  return (
    <p ref={ref} className={`whitespace-nowrap overflow-hidden ${className ?? ""}`}>
      {children}
    </p>
  );
}

function getMonthKey(date: Date): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function getMondayKey(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().split("T")[0];
}

function formatVol(v: number): string {
  return Math.round(v).toLocaleString();
}

interface Props {
  sessions: SessionSummary[];
  prs: PREntry[];
  exerciseOptions: ExerciseOption[];
}

export function StatsClient({ sessions, prs, exerciseOptions }: Props) {
  const [range, setRange] = useState<Range>("30");
  const [prMuscleFilter, setPrMuscleFilter] = useState<string>("all");
  const [prPage, setPrPage] = useState(0);
  const PR_PAGE_SIZE = 15;
  const prListRef = useRef<HTMLDivElement>(null);
  const colors = useChartColors();
  const C = {
    primary: colors.chart4,
    grid: colors.border,
    tick: colors.mutedFg,
    tooltip: { bg: colors.card, border: colors.border, text: colors.cardFg },
  };

  function changePrPage(next: number) {
    setPrPage(next);
    prListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const cutoff = useMemo(() => {
    if (range === "all") return "";
    const d = new Date();
    d.setDate(d.getDate() - Number(range));
    return d.toISOString();
  }, [range]);

  const filtered = useMemo(
    () => (cutoff === "" ? sessions : sessions.filter((s) => s.startedAt >= cutoff)),
    [sessions, cutoff]
  );

  // ── Overview numbers ───────────────────────────────────────────────────────
  const totalWorkouts = filtered.length;
  const totalHours = filtered.reduce((a, s) => a + s.durationMinutes, 0) / 60;
  const totalVol = filtered.reduce((a, s) => a + s.totalVolume, 0);
  const totalReps = filtered.reduce((a, s) => a + s.totalReps, 0);

  // ── Averages ──────────────────────────────────────────────────────────────
  const avgDuration = totalWorkouts > 0 ? filtered.reduce((a, s) => a + s.durationMinutes, 0) / totalWorkouts : 0;
  const avgVolume = totalWorkouts > 0 ? totalVol / totalWorkouts : 0;
  const avgExercises = totalWorkouts > 0 ? filtered.reduce((a, s) => a + s.exerciseCount, 0) / totalWorkouts : 0;

  // ── Rest patterns ─────────────────────────────────────────────────────────
  const restPatterns = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    if (sorted.length < 2) return { avgDays: null, longestGap: null };
    let totalGap = 0;
    let longestGap = 0;
    for (let i = 1; i < sorted.length; i++) {
      const gap =
        (new Date(sorted[i].startedAt).getTime() -
          new Date(sorted[i - 1].startedAt).getTime()) /
        (1000 * 60 * 60 * 24);
      totalGap += gap;
      longestGap = Math.max(longestGap, gap);
    }
    return {
      avgDays: totalGap / (sorted.length - 1),
      longestGap,
    };
  }, [filtered]);

  // ── Frequency by week/month ──────────────────────────────────────────────
  const useMonthlyBuckets = range === "all" || range === "180";
  const freqData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of filtered) {
      const key = useMonthlyBuckets
        ? getMonthKey(new Date(s.startedAt))
        : getMondayKey(new Date(s.startedAt));
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return Object.entries(counts)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, count]) => {
        let label: string;
        if (useMonthlyBuckets) {
          const [year, month] = key.split("-");
          const d = new Date(Number(year), Number(month) - 1, 1);
          label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        } else {
          const monday = new Date(key);
          const sunday = new Date(monday);
          sunday.setDate(monday.getDate() + 6);
          const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
          label = monday.getMonth() === sunday.getMonth()
            ? `${fmt(monday)}–${sunday.getDate()}`
            : `${fmt(monday)}–${fmt(sunday)}`;
        }
        return { label, count };
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, useMonthlyBuckets]);

  // ── Ratings trend ─────────────────────────────────────────────────────────
  const ratingsData = useMemo(
    () =>
      filtered
        .filter((s) => s.rating !== null)
        .map((s) => ({
          label: new Date(s.startedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          rating: s.rating as number,
        })),
    [filtered]
  );

  // ── Volume by muscle ──────────────────────────────────────────────────────
  const muscleVolumeData = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const s of filtered) {
      for (const [muscle, vol] of Object.entries(s.volumeByMuscle)) {
        totals[muscle] = (totals[muscle] ?? 0) + vol;
      }
    }
    return Object.entries(totals)
      .filter(([muscle]) => muscle !== "cardio")
      .sort(([, a], [, b]) => b - a)
      .map(([muscle, volume]) => ({ muscle, volume }));
  }, [filtered]);

  // ── Muscle sets by muscle (for balance radar) ────────────────────────────
  const MUSCLE_ORDER = [
    "chest", "shoulders", "triceps", "back", "biceps",
    "legs", "hamstrings", "glutes", "calves", "core", "traps", "forearms",
  ];

  const muscleSetData = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const s of filtered) {
      for (const [muscle, sets] of Object.entries(s.setsByMuscle)) {
        totals[muscle] = (totals[muscle] ?? 0) + sets;
      }
    }
    const known = MUSCLE_ORDER
      .filter((m) => totals[m] > 0)
      .map((m) => ({ muscle: m, sets: totals[m] }));
    const other = Object.entries(totals)
      .filter(([m]) => !MUSCLE_ORDER.includes(m))
      .map(([muscle, sets]) => ({ muscle, sets }));
    return [...known, ...other];
  }, [filtered]);

  // ── Muscle balance radar ──────────────────────────────────────────────────
  const radarData = useMemo(() => {
    if (muscleSetData.length === 0) return [];
    const total = muscleSetData.reduce((sum, d) => sum + d.sets, 0) || 1;
    return muscleSetData.map((d) => ({
      muscle: d.muscle,
      sets: d.sets,
      value: Math.round((d.sets / total) * 100),
    }));
  }, [muscleSetData]);

  // ── Volume trend (weekly or monthly) ────────────────────────────────────
  const weeklyVolumeData = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const s of filtered) {
      const key = useMonthlyBuckets
        ? getMonthKey(new Date(s.startedAt))
        : getMondayKey(new Date(s.startedAt));
      totals[key] = (totals[key] ?? 0) + s.totalVolume;
    }
    return Object.entries(totals)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, volume]) => {
        let label: string;
        if (useMonthlyBuckets) {
          const [year, month] = key.split("-");
          const d = new Date(Number(year), Number(month) - 1, 1);
          label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        } else {
          const monday = new Date(key);
          const sunday = new Date(monday);
          sunday.setDate(monday.getDate() + 6);
          const fmt = (d: Date) =>
            d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
          label =
            monday.getMonth() === sunday.getMonth()
              ? `${fmt(monday)}–${sunday.getDate()}`
              : `${fmt(monday)}–${fmt(sunday)}`;
        }
        return { label, volume: Math.round(volume) };
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, useMonthlyBuckets]);

  // ── e1RM progression ──────────────────────────────────────────────────────
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(
    exerciseOptions[0]?.id ?? ""
  );
  const [e1rmPoints, setE1rmPoints] = useState<{ date: string; e1rm: number }[]>([]);
  const [e1rmLoading, setE1rmLoading] = useState(false);

  useEffect(() => {
    if (!selectedExerciseId) return;
    let cancelled = false;
    setE1rmLoading(true);
    const supabase = createClient();
    supabase
      .from("workout_sessions")
      .select(
        `started_at, session_exercises!inner(exercise_id, sets(weight, reps, is_warmup))`
      )
      .eq("session_exercises.exercise_id", selectedExerciseId)
      .eq("status", "completed")
      .order("started_at")
      .then(({ data }) => {
        if (cancelled) return;
        const points: { date: string; e1rm: number }[] = [];
        for (const session of (data ?? []) as any[]) {
          const allSets = session.session_exercises.flatMap((se: any) => se.sets);
          let maxE1rm = 0;
          for (const set of allSets) {
            if (!set.is_warmup && set.weight > 0 && set.reps > 0) {
              const e1rm = Number(set.weight) * (1 + Number(set.reps) / 30);
              maxE1rm = Math.max(maxE1rm, e1rm);
            }
          }
          if (maxE1rm > 0) {
            points.push({
              date: new Date(session.started_at).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              }),
              e1rm: Math.round(maxE1rm * 10) / 10,
            });
          }
        }
        setE1rmPoints(points);
        setE1rmLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedExerciseId]);

  // ── Top exercises ─────────────────────────────────────────────────────────
  const topExercisesData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of filtered) {
      for (const name of s.exerciseNames) {
        counts[name] = (counts[name] ?? 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, sessions]) => ({ name, sessions }));
  }, [filtered]);

  // ── PR board ──────────────────────────────────────────────────────────────
  const prMuscles = useMemo(
    () => ["all", ...Array.from(new Set(prs.map((p) => p.muscle))).sort()],
    [prs]
  );
  const filteredPRs = useMemo(() => {
    const list = prMuscleFilter === "all" ? prs : prs.filter((p) => p.muscle === prMuscleFilter);
    return list;
  }, [prs, prMuscleFilter]);

  const prPageCount = Math.ceil(filteredPRs.length / PR_PAGE_SIZE);
  const pagedPRs = filteredPRs.slice(prPage * PR_PAGE_SIZE, (prPage + 1) * PR_PAGE_SIZE);

  function formatPRValue(pr: PREntry): string {
    if (pr.recordType === "max_reps") return `${Math.round(pr.value)} reps`;
    return `${+Number(pr.value).toFixed(1)} kg`;
  }

  // ── common tooltip style ──────────────────────────────────────────────────
  const tooltipStyle = {
    backgroundColor: C.tooltip.bg,
    border: `1px solid ${C.tooltip.border}`,
    borderRadius: 8,
    color: C.tooltip.text,
    fontSize: 12,
  };

  const tt = (label: string | number | null | undefined, value: string | number | null | undefined) => (
    <div style={{ ...tooltipStyle, padding: "6px 10px" }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{label}</p>
      <p style={{ margin: 0 }}>{value}</p>
    </div>
  );

  const cap = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  // ── JSX chart blocks (reused in both mobile tabs and desktop grid) ─────────
  const freqChart = (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Workout Frequency
        </CardTitle>
      </CardHeader>
      <CardContent>
        {freqData.length === 0 ? (
          <Empty className="border-0 py-4">
            <EmptyHeader>
              <EmptyTitle className="text-sm font-normal text-muted-foreground">No data in this range</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={freqData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={({ label, payload }) => !payload?.length ? null : tt(String(label), `${payload[0].value} workouts`)} />
              <Bar dataKey="count" name="Workouts" fill={C.primary} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );

  const ratingsChart = ratingsData.length > 0 ? (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Workout Ratings
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={ratingsData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
            <XAxis dataKey="label" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ stroke: "rgba(255,255,255,0.1)", strokeWidth: 1 }} content={({ label, payload }) => !payload?.length ? null : tt(String(label), `${payload[0].value} / 5`)} />
            <Line type="monotone" dataKey="rating" name="Rating" stroke={C.primary} strokeWidth={2} dot={{ fill: C.primary, r: 3 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  ) : null;

  const muscleChart = (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Volume by Muscle Group (kg)
        </CardTitle>
      </CardHeader>
      <CardContent>
        {muscleVolumeData.length === 0 ? (
          <Empty className="border-0 py-4">
            <EmptyHeader>
              <EmptyTitle className="text-sm font-normal text-muted-foreground">No data in this range</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(160, muscleVolumeData.length * 32)}>
            <BarChart layout="vertical" data={muscleVolumeData} margin={{ top: 4, right: 16, bottom: 0, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
              <XAxis type="number" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={formatVol} />
              <YAxis type="category" dataKey="muscle" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={72} tickFormatter={(v: string) => v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} />
              <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={({ label, payload }) => !payload?.length ? null : tt(typeof label === "string" ? cap(label) : label, `${formatVol(Number(payload[0].value))} kg`)} />
              <Bar dataKey="volume" radius={[0, 4, 4, 0]} fill={C.primary} label={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );

  const radarChart = radarData.length >= 3 ? (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Muscle Group Balance (% of sets)
        </CardTitle>
      </CardHeader>
      <CardContent className="flex justify-center">
        <ResponsiveContainer width="100%" height={260}>
          <RadarChart data={radarData} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
            <PolarGrid stroke={C.grid} />
            <PolarAngleAxis dataKey="muscle" tick={{ fill: C.tick, fontSize: 10 }} tickFormatter={(v: string) => v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} />
            <Radar dataKey="value" stroke={C.primary} fill={C.primary} fillOpacity={0.2} strokeWidth={2} />
            <Tooltip content={({ payload }) => {
              if (!payload?.length) return null;
              const { muscle, value, sets } = payload[0].payload as { muscle: string; value: number; sets: number };
              return tt(cap(muscle), `${value}% of sets (${sets} sets)`);
            }} />
          </RadarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  ) : null;

  const volTrendChart = (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Weekly Volume Trend
        </CardTitle>
      </CardHeader>
      <CardContent>
        {weeklyVolumeData.length === 0 ? (
          <Empty className="border-0 py-4">
            <EmptyHeader>
              <EmptyTitle className="text-sm font-normal text-muted-foreground">No data in this range</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={weeklyVolumeData} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={formatVol} />
              <Tooltip content={({ label, payload }) => !payload?.length ? null : tt(String(label), `${formatVol(payload[0].value as number)} kg`)} />
              <Line type="monotone" dataKey="volume" name="Volume" stroke={C.primary} strokeWidth={2} dot={{ fill: C.primary, r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );

  const progressionChart = exerciseOptions.length > 0 ? (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          e1RM Progression
        </CardTitle>
        <Select value={selectedExerciseId} onValueChange={setSelectedExerciseId}>
          <SelectTrigger className="h-7 w-40 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {exerciseOptions.map((ex) => (
              <SelectItem key={ex.id} value={ex.id} className="text-xs">
                {ex.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {e1rmLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : e1rmPoints.length === 0 ? (
          <Empty className="border-0 py-4">
            <EmptyHeader>
              <EmptyTitle className="text-sm font-normal text-muted-foreground">No data for this exercise</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={e1rmPoints} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="date" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip content={({ label, payload }) => !payload?.length ? null : tt(String(label), `${payload[0].value} kg`)} />
              <Line type="monotone" dataKey="e1rm" name="e1RM" stroke={colors.chart2} strokeWidth={2} dot={{ fill: colors.chart2, r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  ) : null;

  const topExercisesChart = topExercisesData.length > 0 ? (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Top Exercises
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 pb-4">
        <ResponsiveContainer width="100%" height="100%" minHeight={topExercisesData.length * 28}>
          <BarChart layout="vertical" data={topExercisesData} margin={{ top: 4, right: 32, bottom: 0, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
            <XAxis type="number" tick={{ fill: C.tick, fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis
              type="category"
              dataKey="name"
              axisLine={false}
              tickLine={false}
              width={110}
              tick={({ x, y, payload }: { x: string | number; y: string | number; payload: { value: string } }) => {
                const name = payload.value;
                const truncated = name.length > 16 ? name.slice(0, 15) + "…" : name;
                return (
                  <text x={x} y={y} textAnchor="end" dominantBaseline="middle" fill={C.tick} fontSize={10}>
                    {truncated}
                  </text>
                );
              }}
            />
            <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={({ label, payload }) => !payload?.length ? null : tt(String(label), `${payload[0].value} sessions`)} />
            <Bar dataKey="sessions" fill={C.primary} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  ) : null;

  const prBoard = (
    <>
      <div ref={prListRef} className="flex gap-1.5 flex-wrap">
        {prMuscles.map((m) => (
          <button
            key={m}
            onClick={() => { setPrMuscleFilter(m); setPrPage(0); }}
            className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
              prMuscleFilter === m
                ? "bg-primary/20 text-primary"
                : "bg-muted/50 text-muted-foreground hover:bg-muted"
            }`}
          >
            {m}
          </button>
        ))}
      </div>
      {filteredPRs.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            No personal records yet
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {pagedPRs.map((pr, i) => (
            <Card
              key={i}
              className="ring-0 border border-amber-500/30 bg-amber-500/12"
            >
              <CardContent className="flex items-center gap-3 p-4">
                <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{pr.exerciseName}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {pr.muscle} · {PR_LABELS[pr.recordType]}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold tabular-nums">{formatPRValue(pr)}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(pr.achievedAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
          {prPageCount > 1 && (
            <div className="flex items-center justify-between pt-1">
              <button
                onClick={() => changePrPage(Math.max(0, prPage - 1))}
                disabled={prPage === 0}
                className="flex items-center gap-1 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="text-xs text-muted-foreground">
                {prPage + 1} / {prPageCount}
              </span>
              <button
                onClick={() => changePrPage(Math.min(prPageCount - 1, prPage + 1))}
                disabled={prPage === prPageCount - 1}
                className="flex items-center gap-1 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-30"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="flex flex-col p-4 pt-6 pb-24 gap-6">
      <header className="flex flex-col gap-3">
        <div>
          <h1 className="text-2xl font-bold">Statistics</h1>
          <p className="text-sm text-muted-foreground">Your training progress</p>
        </div>
        <div className="flex gap-1.5">
          {([
            { value: "7", label: "1 week" },
            { value: "30", label: "1 month" },
            { value: "180", label: "6 months" },
            { value: "all", label: "All time" },
          ] as { value: Range; label: string }[]).map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setRange(value)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                range === value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {sessions.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center text-muted-foreground">
            <p className="text-sm">Complete workouts to see your stats &amp; charts</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* ── Summary ── */}
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {[
                  { label: "Workouts", value: totalWorkouts },
                  { label: "Hours", value: totalHours.toFixed(1) },
                  { label: "Volume", value: `${formatVol(totalVol)} kg` },
                  { label: "Total Reps", value: totalReps.toLocaleString() },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                    <FitText className="text-2xl font-bold tabular-nums leading-tight">{item.value}</FitText>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* ── Activity ── */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">Activity</h2>
            {freqChart}
            {ratingsChart}
          </div>

          {/* ── Volume ── */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">Volume</h2>
            {volTrendChart}
            {muscleChart}
            {radarChart}
          </div>

          {/* ── Strength Progress ── */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">Strength Progress</h2>
            {progressionChart}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Session Averages</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 pb-4">
                {[
                  { label: "Avg duration", value: totalWorkouts === 0 ? "—" : `${Math.round(avgDuration)} min` },
                  { label: "Avg volume / session", value: totalWorkouts === 0 ? "—" : `${formatVol(avgVolume)} kg` },
                  { label: "Avg exercises / session", value: totalWorkouts === 0 ? "—" : avgExercises.toFixed(1) },
                  { label: "Avg rest between sessions", value: restPatterns.avgDays === null ? "—" : `${restPatterns.avgDays.toFixed(1)} days` },
                  { label: "Longest gap", value: restPatterns.longestGap === null ? "—" : `${Math.round(restPatterns.longestGap)} days` },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-lg font-bold tabular-nums">{value}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
            {topExercisesChart}
          </div>

          {/* ── Personal Records ── */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">Personal Records</h2>
            {prBoard}
          </div>
        </>
      )}
    </div>
  );
}
