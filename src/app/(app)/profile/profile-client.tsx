"use client";

import { useState, useMemo } from "react";
import { useChartColors } from "@/lib/use-chart-colors";
import { toast } from "sonner";
import { Settings, User, Plus, Info, Pencil, Trash2, CalendarIcon } from "lucide-react";
import Link from "next/link";
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import type { RecoveryEntry } from "@/lib/workout/muscle-recovery";
import Model from "react-body-highlighter";
import type { IExerciseData } from "react-body-highlighter";

function DatePicker({ value, onChange, placeholder = "Pick a date" }: {
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
  placeholder?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "w-full justify-start text-left font-normal",
            !value && "text-muted-foreground"
          )}
        >
          <CalendarIcon data-icon="inline-start" />
          {value
            ? value.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
            : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={onChange}
          disabled={(d) => d > new Date()}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}

export type BodyWeightLog = {
  id: string;
  weight: number;
  loggedAt: string;
};

export type { RecoveryEntry };

interface ProfileClientProps {
  email: string;
  displayName: string;
  preferredUnit: "kg" | "lbs";
  bodyWeightLogs: BodyWeightLog[];
  recoveryData: RecoveryEntry[];
}

const STATUS_DOT: Record<RecoveryEntry["status"], string> = {
  fresh: "bg-green-400",
  recovering: "bg-yellow-400",
  fatigued: "bg-orange-400",
  overtrained: "bg-red-400",
};

// Maps our muscle group names → react-body-highlighter muscle IDs
const MUSCLE_MAP: Record<string, IExerciseData["muscles"]> = {
  back: ["upper-back", "lower-back", "trapezius"],
  biceps: ["biceps"],
  calves: ["calves"],
  chest: ["chest"],
  core: ["abs", "obliques"],
  glutes: ["gluteal"],
  hamstrings: ["hamstring"],
  legs: ["quadriceps"],
  shoulders: ["front-deltoids", "back-deltoids"],
  triceps: ["triceps"],
};

// frequency index (1-based) → highlightedColors index (0-based)
const STATUS_TO_FREQUENCY: Record<RecoveryEntry["status"], number> = {
  fresh: 1,
  recovering: 2,
  fatigued: 3,
  overtrained: 4,
};

// Matches STATUS_DOT colors exactly
const HIGHLIGHTED_COLORS = ["#22c55e", "#eab308", "#f97316", "#ef4444"];

function BodyHeatmap({ recoveryData }: { recoveryData: RecoveryEntry[] }) {
  const data: IExerciseData[] = recoveryData
    .filter((e) => e.hoursSince !== null)
    .flatMap((e) => {
      const muscles = MUSCLE_MAP[e.muscle];
      if (!muscles) return [];
      return [{ name: e.muscle, muscles, frequency: STATUS_TO_FREQUENCY[e.status] }];
    });

  const modelStyle = { width: "100%", maxWidth: 160 };

  return (
    <div className="flex justify-around gap-4">
      <div className="flex flex-col items-center gap-1 flex-1">
        <span className="text-[10px] font-semibold text-muted-foreground tracking-widest">FRONT</span>
        <Model
          data={data}
          type="anterior"
          bodyColor="#52525b"
          highlightedColors={HIGHLIGHTED_COLORS}
          style={modelStyle}
        />
      </div>
      <div className="flex flex-col items-center gap-1 flex-1">
        <span className="text-[10px] font-semibold text-muted-foreground tracking-widest">BACK</span>
        <Model
          data={data}
          type="posterior"
          bodyColor="#52525b"
          highlightedColors={HIGHLIGHTED_COLORS}
          style={modelStyle}
        />
      </div>
    </div>
  );
}

export function ProfileClient({
  email,
  displayName,
  preferredUnit,
  bodyWeightLogs: initialLogs,
  recoveryData,
}: ProfileClientProps) {
  const colors = useChartColors();
  const C = {
    primary: colors.chart4,
    grid: colors.border,
    tick: colors.mutedFg,
    tooltip: { bg: colors.card, border: colors.border, text: colors.cardFg },
  };
  const tooltipStyle = {
    backgroundColor: C.tooltip.bg,
    border: `1px solid ${C.tooltip.border}`,
    borderRadius: 8,
    color: C.tooltip.text,
    fontSize: 12,
  };
  const tt = (label: string, rows: { name: string; value: string }[]) => (
    <div style={{ ...tooltipStyle, padding: "8px 10px", minWidth: 120 }}>
      <p style={{ margin: "0 0 4px", fontWeight: 600, fontSize: 11, opacity: 0.7 }}>{label}</p>
      {rows.map((r) => (
        <p key={r.name} style={{ margin: 0 }}>
          <span style={{ opacity: 0.65 }}>{r.name}: </span>
          <span style={{ fontWeight: 600 }}>{r.value}</span>
        </p>
      ))}
    </div>
  );
  const [logs, setLogs] = useState<BodyWeightLog[]>(initialLogs);
  const [weightInput, setWeightInput] = useState("");
  const [dateInput, setDateInput] = useState<Date | undefined>(new Date());
  const [loggingWeight, setLoggingWeight] = useState(false);
  const [editingLog, setEditingLog] = useState<BodyWeightLog | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editDate, setEditDate] = useState<Date | undefined>(undefined);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  async function handleLogWeight(e: React.FormEvent) {
    e.preventDefault();
    const val = parseFloat(weightInput);
    if (!val || val <= 0 || val > 500) {
      toast.error("Enter a valid weight");
      return;
    }
    if (!dateInput) {
      toast.error("Pick a date");
      return;
    }
    setLoggingWeight(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("body_weight_logs")
        .insert({ user_id: user.id, weight: val, logged_at: dateInput.toISOString() })
        .select("id, weight, logged_at")
        .single();

      if (error) throw error;

      const newLog: BodyWeightLog = {
        id: data.id,
        weight: Number(data.weight),
        loggedAt: data.logged_at,
      };
      setLogs((prev) => [newLog, ...prev].slice(0, 60));
      setWeightInput("");
      setDateInput(new Date());
      toast.success(`Logged ${val} ${preferredUnit}`);
    } catch {
      toast.error("Failed to log weight");
    } finally {
      setLoggingWeight(false);
    }
  }

  async function handleUpdateLog(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLog) return;
    const val = parseFloat(editWeight);
    if (!val || val <= 0 || val > 500) { toast.error("Enter a valid weight"); return; }
    if (!editDate) { toast.error("Pick a date"); return; }
    setSavingEdit(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("body_weight_logs")
        .update({ weight: val, logged_at: editDate.toISOString() })
        .eq("id", editingLog.id);
      if (error) throw error;
      setLogs((prev) => prev.map((l) => l.id === editingLog.id ? { ...l, weight: val, loggedAt: editDate.toISOString() } : l));
      setEditingLog(null);
      toast.success("Updated");
    } catch {
      toast.error("Failed to update");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteLog() {
    if (!deletingId) return;
    const idToDelete = deletingId;
    setDeletingId(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("body_weight_logs").delete().eq("id", idToDelete);
      if (error) throw error;
      setLogs((prev) => prev.filter((l) => l.id !== idToDelete));
      toast.success("Removed");
    } catch {
      toast.error("Failed to remove entry");
    }
  }

  // Weight chart: raw entries + 7-day rolling average
  const weightChartData = useMemo(() => {
    const sorted = [...logs].sort(
      (a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime()
    );
    return sorted.slice(-30).map((log) => {
      const logTime = new Date(log.loggedAt).getTime();
      const sevenDaysAgo = logTime - 7 * 24 * 60 * 60 * 1000;
      const window = sorted.filter((l) => {
        const t = new Date(l.loggedAt).getTime();
        return t >= sevenDaysAgo && t <= logTime;
      });
      const avg = window.reduce((sum, l) => sum + l.weight, 0) / window.length;
      return {
        label: new Date(log.loggedAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        weight: log.weight,
        avg: parseFloat(avg.toFixed(1)),
      };
    });
  }, [logs]);

  function formatHours(h: number | null): string {
    if (h === null) return "Never";
    if (h < 24) return `${Math.round(h)}h ago`;
    return `${Math.round(h / 24)}d ago`;
  }

  const activeMuscles = recoveryData.filter((e) => e.status !== "fresh" || e.hoursSince !== null);
  const sortedLogs = useMemo(
    () => [...logs].sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime()),
    [logs]
  );

  return (
    <div className="space-y-6 p-4 pt-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Me</h1>
        <Link
          href="/profile/settings"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Settings"
        >
          <Settings className="h-5 w-5" />
        </Link>
      </header>

      {/* User info */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <User className="h-6 w-6 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold">{displayName || "—"}</p>
              <p className="truncate text-sm text-muted-foreground">{email}</p>
            </div>
          </div>

        </CardContent>
      </Card>

      {/* Body weight */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Body Weight
          </CardTitle>
          {logs.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Latest:{" "}
              <span className="font-medium text-foreground">
                {logs[0].weight} {preferredUnit}
              </span>{" "}
              ·{" "}
              {new Date(logs[0].loggedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleLogWeight} className="space-y-2">
            <div className="flex gap-2">
              <Input
                type="number"
                step="0.1"
                min="1"
                max="500"
                placeholder={`Weight in ${preferredUnit}`}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="flex-1"
              />
              <div className="w-40 shrink-0">
                <DatePicker value={dateInput} onChange={setDateInput} />
              </div>
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={loggingWeight || !weightInput}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Log weight
            </Button>
          </form>

          {weightChartData.length > 1 && (
            <ResponsiveContainer width="100%" height={150}>
              <ComposedChart
                data={weightChartData}
                margin={{ top: 4, right: 4, bottom: 0, left: -16 }}
              >
                <defs>
                  <linearGradient id="wGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={C.primary} stopOpacity={0.15} />
                    <stop offset="95%" stopColor={C.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  content={({ label, payload }) => {
                    if (!payload?.length) return null;
                    const rows = payload
                      .filter((p) => p.value !== undefined)
                      .map((p) => ({
                        name: p.dataKey === "avg" ? "7-day avg" : "Raw",
                        value: `${Number(p.value).toFixed(1)} ${preferredUnit}`,
                      }));
                    return tt(String(label), rows);
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="weight"
                  stroke={C.primary}
                  strokeWidth={1}
                  strokeOpacity={0.35}
                  fill="url(#wGrad)"
                  dot={false}
                  activeDot={{ r: 3, fill: C.primary, opacity: 0.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="avg"
                  stroke={C.primary}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4, fill: C.primary }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}

          {logs.length === 0 && (
            <p className="py-2 text-center text-sm text-muted-foreground">
              Log your first weigh-in above
            </p>
          )}

          {sortedLogs.length > 0 && (
            <button
              className="w-full rounded-lg border border-border/60 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
              onClick={() => setShowHistory(true)}
            >
              View all {logs.length} {logs.length === 1 ? "entry" : "entries"}
            </button>
          )}
        </CardContent>
      </Card>

      {/* Muscle recovery map */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Muscle Recovery
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Based on workouts in the last 14 days
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Each muscle group needs time to repair after a workout. The colours show how ready each muscle is to train again — <span className="font-medium text-green-500">green</span> means fully recovered, <span className="font-medium text-yellow-500">yellow</span> means still repairing, <span className="font-medium text-orange-500">orange</span> means tired, and <span className="font-medium text-red-500">red</span> means it has been hit hard recently. Muscles typically recover within 48 hours.
            </p>
          </div>
          <BodyHeatmap recoveryData={recoveryData} />

          {/* Color legend */}
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {(
              [
                { status: "fresh", label: "Recovered" },
                { status: "recovering", label: "Recovering" },
                { status: "fatigued", label: "Fatigued" },
                { status: "overtrained", label: "High load" },
              ] as { status: RecoveryEntry["status"]; label: string }[]
            ).map(({ status, label }) => (
              <span key={status} className="flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
                {label}
              </span>
            ))}
          </div>

          {/* Per-muscle detail for active muscles */}
          {activeMuscles.length > 0 && (
            <div className="space-y-1 border-t pt-3">
              {activeMuscles.map((e) => (
                <div key={e.muscle} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 capitalize">
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[e.status]}`} />
                    {e.muscle}
                  </span>
                  <span className="text-muted-foreground">
                    {e.status === "fresh" ? "Recovered" : e.status}
                    {e.hoursSince !== null && ` · ${formatHours(e.hoursSince)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deletingId} onOpenChange={(o) => !o && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This log entry will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteLog}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={showHistory} onOpenChange={setShowHistory}>
        <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Weight History</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-0.5">
            {sortedLogs.map((log) => {
              const dateStr = new Date(log.loggedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              });
              return (
                <div key={log.id} className="flex items-center gap-2 py-2 border-b border-border/40 last:border-0">
                  <span className="flex-1 text-sm text-muted-foreground">{dateStr}</span>
                  <span className="text-sm font-medium">{log.weight} {preferredUnit}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground"
                    onClick={() => {
                      setEditingLog(log);
                      setEditWeight(String(log.weight));
                      setEditDate(new Date(log.loggedAt));
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => setDeletingId(log.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={!!editingLog} onOpenChange={(o) => !o && setEditingLog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit entry</DialogTitle>
          </DialogHeader>
          <form id="edit-weight-form" onSubmit={handleUpdateLog} className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">Weight ({preferredUnit})</label>
              <Input
                type="number"
                step="0.1"
                min="1"
                max="500"
                value={editWeight}
                onChange={(e) => setEditWeight(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Date</label>
              <DatePicker value={editDate} onChange={setEditDate} />
            </div>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingLog(null)}>Cancel</Button>
            <Button type="submit" form="edit-weight-form" disabled={savingEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
