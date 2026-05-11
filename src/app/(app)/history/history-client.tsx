"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Clock, Dumbbell, Trophy } from "lucide-react";
import { WorkoutDetailSheet } from "@/components/workout/workout-detail-sheet";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { ConsistencyStats, HistorySession } from "./page";

// ─── helpers ────────────────────────────────────────────────────────────────

const RATING_EMOJI: Record<number, string> = {
  1: "😫",
  2: "😕",
  3: "😐",
  4: "🙂",
  5: "💪",
};

const MUSCLE_COLOR: Record<string, string> = {
  chest: "bg-red-500/10 text-red-400",
  back: "bg-blue-500/10 text-blue-400",
  shoulders: "bg-yellow-500/10 text-yellow-400",
  legs: "bg-purple-500/10 text-purple-400",
  hamstrings: "bg-purple-500/10 text-purple-400",
  glutes: "bg-pink-500/10 text-pink-400",
  calves: "bg-orange-500/10 text-orange-400",
  biceps: "bg-cyan-500/10 text-cyan-400",
  triceps: "bg-teal-500/10 text-teal-400",
  core: "bg-green-500/10 text-green-400",
};

function dateKey(iso: string) {
  return iso.slice(0, 10);
}

function formatDuration(mins: number) {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatVol(v: number) {
  return v >= 1000 ? `${(v / 1000).toFixed(1)}k kg` : `${Math.round(v)} kg`;
}

function groupByMonth(sessions: HistorySession[]) {
  const groups: { label: string; sessions: HistorySession[] }[] = [];
  let currentLabel = "";
  for (const s of sessions) {
    const label = new Date(s.startedAt).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    if (label !== currentLabel) {
      groups.push({ label, sessions: [] });
      currentLabel = label;
    }
    groups[groups.length - 1].sessions.push(s);
  }
  return groups;
}

// ─── SessionCard ─────────────────────────────────────────────────────────────

function SessionCard({ s, onClick }: { s: HistorySession; onClick: () => void }) {
  const date = new Date(s.startedAt);
  const dateStr = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return (
    <button className="w-full text-left" onClick={onClick}>
      <Card className="transition-colors hover:bg-muted/30 active:bg-muted/50">
        <CardContent className="px-4 py-3">
          {/* Title row */}
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold leading-snug">
              {s.templateName ?? "Custom Workout"}
            </p>
          </div>

          {/* Date + stats + rating spread across full width */}
          <div className="mt-1 flex items-center justify-between text-sm text-muted-foreground">
            <span>{dateStr}</span>
            <div className="flex items-center gap-3">
              {s.durationMinutes != null && (
                <span className="inline-flex items-center gap-1 leading-none">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  {formatDuration(s.durationMinutes)}
                </span>
              )}
              {s.totalVolume != null && (
                <span className="inline-flex items-center gap-1 leading-none">
                  <Dumbbell className="h-3.5 w-3.5 shrink-0" />
                  {formatVol(s.totalVolume)}
                </span>
              )}
              {s.prCount > 0 && (
                <span className="inline-flex items-center gap-1 leading-none text-amber-400">
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  {s.prCount}
                </span>
              )}
              {s.rating && (
                <span className="inline-flex items-center gap-1 leading-none">
                  <span className="text-sm leading-none">{RATING_EMOJI[s.rating]}</span>
                </span>
              )}
            </div>
          </div>

          {/* Muscle chips */}
          {s.muscles.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {s.muscles.slice(0, 5).map((m) => (
                <span
                  key={m}
                  className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                    MUSCLE_COLOR[m] ?? "bg-muted text-muted-foreground"
                  }`}
                >
                  {m.replace(/_/g, " ")}
                </span>
              ))}
            </div>
          )}

          {/* Rating comment */}
          {s.ratingComment && (
            <p className="mt-2 text-xs italic text-muted-foreground">
              &ldquo;{s.ratingComment}&rdquo;
            </p>
          )}
        </CardContent>
      </Card>
    </button>
  );
}

// ─── CalendarView ────────────────────────────────────────────────────────────

const DOW_LABELS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function CalendarView({
  sessions,
  onSelect,
}: {
  sessions: HistorySession[];
  onSelect: (id: string) => void;
}) {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<string | null>(todayKey);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, HistorySession[]>();
    for (const s of sessions) {
      const key = dateKey(s.startedAt);
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return map;
  }, [sessions]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7;
  const monthLabel = new Date(year, month, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const atCurrentMonth =
    year === today.getFullYear() && month === today.getMonth();

  function prevMonth() {
    setSelectedDay(null);
    if (month === 0) {
      setMonth(11);
      setYear(year - 1);
    } else {
      setMonth(month - 1);
    }
  }

  function nextMonth() {
    setSelectedDay(null);
    if (month === 11) {
      setMonth(0);
      setYear(year + 1);
    } else {
      setMonth(month + 1);
    }
  }

  const selectedSessions = selectedDay ? (sessionsByDay.get(selectedDay) ?? []) : [];

  return (
    <div className="space-y-4">
      {/* Month navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={prevMonth}
          className="rounded-md p-1.5 hover:bg-muted transition-colors"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="font-semibold">{monthLabel}</span>
        <button
          onClick={nextMonth}
          disabled={atCurrentMonth}
          className="rounded-md p-1.5 hover:bg-muted transition-colors disabled:opacity-30"
          aria-label="Next month"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Day-of-week headers */}
      <div className="grid grid-cols-7 text-center">
        {DOW_LABELS.map((d) => (
          <div key={d} className="py-1 text-[11px] font-medium text-muted-foreground">
            {d}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7 gap-y-1">
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const hasWorkout = sessionsByDay.has(key);
          const isToday =
            today.getFullYear() === year &&
            today.getMonth() === month &&
            today.getDate() === day;
          const isSelected = selectedDay === key;

          return (
            <button
              key={key}
              onClick={() => setSelectedDay(isSelected ? null : key)}
              className={[
                "relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-sm font-medium transition-colors",
                isSelected
                  ? "bg-primary text-primary-foreground"
                  : isToday
                  ? "border border-primary text-primary"
                  : "hover:bg-muted",
              ].join(" ")}
            >
              {day}
              {hasWorkout && (
                <span
                  className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${
                    isSelected ? "bg-primary-foreground" : "bg-primary"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Selected day detail */}
      {selectedDay && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-medium text-muted-foreground">
            {new Date(selectedDay + "T12:00:00").toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
          {selectedSessions.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-muted-foreground">
              <span className="text-lg">😴</span>
              <span className="text-sm">Rest day</span>
            </div>
          ) : (
            selectedSessions.map((s) => (
              <SessionCard key={s.id} s={s} onClick={() => onSelect(s.id)} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function HistoryClient({ sessions, consistency }: { sessions: HistorySession[]; consistency: ConsistencyStats }) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState(20);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const visibleSessions = sessions.filter((s) => !deletedIds.has(s.id));
  const pagedSessions = visibleSessions.slice(0, visibleCount);
  const groups = useMemo(() => groupByMonth(pagedSessions), [pagedSessions]);
  const hasMore = visibleCount < visibleSessions.length;

  // Reset page count when switching to list view
  useEffect(() => {
    if (view === "list") setVisibleCount(20);
  }, [view]);

  // Infinite scroll sentinel
  useEffect(() => {
    if (!sentinelRef.current || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisibleCount((c) => c + 20);
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, groups]);

  return (
    <Tabs
      value={view}
      onValueChange={(v) => setView(v as "list" | "calendar")}
      className="p-4 pt-6 gap-4 lg:max-w-2xl lg:mx-auto"
    >
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">History</h1>
        <TabsList>
          <TabsTrigger value="list">List</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
        </TabsList>
      </header>

      <Card>
        <CardContent className="grid grid-cols-3 gap-2 p-4">
          <div>
            <p className="text-xs text-muted-foreground">Current streak</p>
            <p className="text-xl font-bold tabular-nums">
              {consistency.currentStreak}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                {consistency.currentStreak === 1 ? "week" : "weeks"}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Best streak</p>
            <p className="text-xl font-bold tabular-nums">
              {consistency.longestStreak}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                {consistency.longestStreak === 1 ? "week" : "weeks"}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Fav. day</p>
            <p className="text-xl font-bold leading-tight">{consistency.mostActiveDay ?? "—"}</p>
          </div>
        </CardContent>
      </Card>

      <TabsContent value="list">
        {visibleSessions.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <p className="text-sm">No completed workouts yet</p>
              <p className="mt-1 text-xs">Finish a workout to see it here</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {groups.map(({ label, sessions: gs }) => (
              <div key={label} className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  {label}
                </h2>
                {gs.map((s) => (
                  <SessionCard key={s.id} s={s} onClick={() => setDetailId(s.id)} />
                ))}
              </div>
            ))}
            {/* Infinite scroll sentinel */}
            <div ref={sentinelRef} className="py-1" />
            {!hasMore && visibleSessions.length > 20 && (
              <p className="pb-4 text-center text-xs text-muted-foreground">All workouts loaded</p>
            )}
          </div>
        )}
      </TabsContent>

      <TabsContent value="calendar">
        <CalendarView sessions={visibleSessions} onSelect={setDetailId} />
      </TabsContent>

      <WorkoutDetailSheet
        sessionId={detailId}
        onClose={() => setDetailId(null)}
        onDeleted={(id) => {
          setDeletedIds((prev) => new Set([...prev, id]));
          setDetailId(null);
        }}
      />
    </Tabs>
  );
}
