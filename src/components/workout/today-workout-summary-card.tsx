"use client";

import { useState } from "react";
import { CheckCircle2, Star, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { WorkoutDetailSheet } from "@/components/workout/workout-detail-sheet";
import { useUserPreferences } from "@/contexts/user-preferences-context";

type PRItem = { exerciseName: string; recordType: string; value: number };

type Props = {
  sessionId: string;
  startedAt: string;
  endedAt: string | null;
  totalVolume: number | null;
  rating: number | null;
  templateName: string | null;
  exerciseCount: number;
  prItems: PRItem[];
};

export function TodayWorkoutSummaryCard({
  sessionId,
  startedAt,
  endedAt,
  totalVolume,
  rating,
  templateName,
  exerciseCount,
  prItems,
}: Props) {
  const { weightUnit } = useUserPreferences();
  const [sheetOpen, setSheetOpen] = useState(false);

  const duration = formatDuration(startedAt, endedAt);
  const volume = formatVolume(totalVolume, weightUnit);

  const visiblePRs = prItems.slice(0, 4);
  const prOverflow = prItems.length - visiblePRs.length;

  return (
    <>
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-green-500">Workout Complete</p>
            <p className="text-2xl font-bold">{templateName ?? "Custom workout"}</p>
          </div>
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-500/70" />
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/10 rounded-xl bg-black/20 text-center">
          <div className="py-3 pr-3 pl-2">
            <p className="text-lg font-semibold tabular-nums">{duration ?? "—"}</p>
            <p className="text-xs text-muted-foreground">Duration</p>
          </div>
          <div className="px-3 py-3">
            <p className="text-lg font-semibold tabular-nums">{volume ?? "—"}</p>
            <p className="text-xs text-muted-foreground">Volume</p>
          </div>
          <div className="py-3 pl-3 pr-2">
            <p className="text-lg font-semibold tabular-nums">{exerciseCount}</p>
            <p className="text-xs text-muted-foreground">Exercises</p>
          </div>
        </div>

        {prItems.length > 0 && (
          <div className="rounded-xl bg-yellow-500/10 px-3 py-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-3.5 w-3.5 text-yellow-500" />
              <span className="text-xs font-semibold text-yellow-500 uppercase tracking-wide">
                {prItems.length} new PR{prItems.length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="space-y-1.5">
              {visiblePRs.map((pr, i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-yellow-100/90 truncate">
                    {pr.exerciseName}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-yellow-500/70">
                      {formatRecordType(pr.recordType)}
                    </span>
                    <span className="text-sm font-semibold text-yellow-200 tabular-nums">
                      {formatPRValue(pr.recordType, pr.value, weightUnit)}
                    </span>
                  </div>
                </div>
              ))}
              {prOverflow > 0 && (
                <p className="text-xs text-yellow-500/60">+{prOverflow} more</p>
              )}
            </div>
          </div>
        )}

        {rating != null && (
          <div className="flex items-center gap-0.5">
            {Array.from({ length: 5 }, (_, i) => (
              <Star
                key={i}
                className={`h-3.5 w-3.5 ${
                  i < rating
                    ? "fill-yellow-400 text-yellow-400"
                    : "text-muted-foreground/30"
                }`}
              />
            ))}
          </div>
        )}

        <Button variant="outline" className="w-full" size="sm" onClick={() => setSheetOpen(true)}>
          View full summary
        </Button>
      </CardContent>
    </Card>

    <WorkoutDetailSheet
      sessionId={sheetOpen ? sessionId : null}
      onClose={() => setSheetOpen(false)}
    />
    </>
  );
}

function formatDuration(startedAt: string, endedAt: string | null): string | null {
  if (!endedAt) return null;
  const mins = Math.round(
    (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000
  );
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function formatVolume(volume: number | null, unit: "kg" | "lbs"): string | null {
  if (volume == null) return null;
  const val = unit === "lbs" ? volume * 2.20462 : volume;
  return `${Math.round(val).toLocaleString()} ${unit}`;
}

function formatRecordType(type: string): string {
  switch (type) {
    case "max_weight": return "Max weight";
    case "max_reps":   return "Max reps";
    case "max_volume": return "Best volume";
    case "max_e1rm":   return "Est. 1RM";
    default:           return type;
  }
}

function formatPRValue(type: string, value: number, unit: "kg" | "lbs"): string {
  if (type === "max_reps") return `${value} reps`;
  const converted = unit === "lbs" ? value * 2.20462 : value;
  return `${Math.round(converted * 10) / 10} ${unit}`;
}
