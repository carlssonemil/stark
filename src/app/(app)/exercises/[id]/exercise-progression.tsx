"use client";

import { useState, useMemo } from "react";
import { useChartColors } from "@/lib/use-chart-colors";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export type ProgressionPoint = {
  date: string;
  e1rm: number;
  volume: number;
  maxWeight: number;
};


type TimeRange = "1m" | "3m" | "6m" | "All";

interface Props {
  data: ProgressionPoint[];
}

export function ExerciseProgression({ data }: Props) {
  const [range, setRange] = useState<TimeRange>("3m");
  const colors = useChartColors();
  const C = {
    primary: colors.chart4,
    blue: colors.chart3,
    amber: colors.chart1,
    grid: colors.border,
    tick: colors.mutedFg,
  };
  const tooltipStyle = {
    backgroundColor: colors.card,
    border: `1px solid ${colors.border}`,
    borderRadius: 8,
    color: colors.cardFg,
    fontSize: 12,
  };

  const chartData = useMemo(() => {
    let pts = data;
    if (range !== "All" && data.length > 0) {
      const months = range === "1m" ? 1 : range === "3m" ? 3 : 6;
      const cutoff = new Date();
      cutoff.setMonth(cutoff.getMonth() - months);
      pts = data.filter((d) => d.date >= cutoff.toISOString());
    }
    return pts.map((d) => ({
      ...d,
      label: new Date(d.date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
    }));
  }, [data, range]);

  if (data.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-muted-foreground">
          Complete workouts with this exercise to see progression charts
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Range selector */}
      <div className="flex">
        <div className="flex w-full rounded-lg border border-border bg-card text-xs">
          {(["1m", "3m", "6m", "All"] as TimeRange[]).map((r, i, arr) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`flex-1 py-1.5 text-center transition-colors ${
                range === r
                  ? "bg-primary/20 font-semibold text-primary"
                  : "text-muted-foreground hover:text-foreground"
              } ${i === 0 ? "rounded-l-md" : i === arr.length - 1 ? "rounded-r-md" : ""}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {chartData.length === 0 ? (
        <Empty className="border-0 py-4">
          <EmptyHeader>
            <EmptyTitle className="text-sm font-normal text-muted-foreground">No data in this time range</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          {/* Estimated 1RM */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Estimated 1RM — Epley Formula (kg)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart
                  data={chartData}
                  margin={{ top: 4, right: 4, bottom: 0, left: -16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={C.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: C.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: C.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [`${v} kg`, "est. 1RM"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="e1rm"
                    stroke={C.primary}
                    strokeWidth={2}
                    dot={{ fill: C.primary, r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Max weight */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Max Weight per Session (kg)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={140}>
                <LineChart
                  data={chartData}
                  margin={{ top: 4, right: 4, bottom: 0, left: -16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={C.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: C.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: C.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [`${v} kg`, "max weight"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="maxWeight"
                    stroke={C.blue}
                    strokeWidth={2}
                    dot={{ fill: C.blue, r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Volume per session */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Volume per Session (kg)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={140}>
                <BarChart
                  data={chartData}
                  margin={{ top: 4, right: 4, bottom: 0, left: -16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={C.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: C.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: C.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [`${v} kg`, "volume"]}
                  />
                  <Bar
                    dataKey="volume"
                    fill={C.amber}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
