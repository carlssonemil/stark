"use client";

import { useState, useEffect } from "react";
import { Plus, MoreVertical, Calendar, Pencil, Trash2, Dumbbell, Check, Download, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { CreateEditTemplateSheet } from "@/components/templates/create-edit-template-sheet";
import { ImportPresetSheet } from "@/components/templates/import-preset-sheet";
import { ExerciseList } from "@/components/exercises/exercise-list";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useTemplateStore, type Template } from "@/stores/template-store";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { projectRecoveryForDay } from "@/lib/workout/muscle-recovery";
import type { RecoveryEntry } from "@/lib/workout/muscle-recovery";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Monday-first display order; day values match JS getDay() (0=Sun)
const WEEK = [
  { label: "Mon", day: 1 },
  { label: "Tue", day: 2 },
  { label: "Wed", day: 3 },
  { label: "Thu", day: 4 },
  { label: "Fri", day: 5 },
  { label: "Sat", day: 6 },
  { label: "Sun", day: 0 },
];

type ScheduleRow = {
  dayOfWeek: number;
  templateId: string;
  templateName: string;
};

type Exercise = {
  id: string;
  name: string;
  muscle_group: string;
  secondary_muscles: string[];
  equipment: string;
  is_default: boolean;
};

type Props = {
  initialSchedule: ScheduleRow[];
  exercises: Exercise[];
  countMap: Record<string, number>;
  recoveryMap: Record<string, RecoveryEntry>;
};

/** Returns muscles in a template that will be fatigued/overtrained on the given day. */
function getWarningMuscles(
  template: Template,
  dayOfWeek: number,
  recoveryMap: Record<string, RecoveryEntry>
): { muscle: string; status: "fatigued" | "overtrained" }[] {
  const seen = new Set<string>();
  const warnings: { muscle: string; status: "fatigued" | "overtrained" }[] = [];
  for (const ex of template.exercises) {
    if (seen.has(ex.muscleGroup)) continue;
    seen.add(ex.muscleGroup);
    const projected = projectRecoveryForDay(recoveryMap[ex.muscleGroup], dayOfWeek);
    if (projected === "fatigued" || projected === "overtrained") {
      warnings.push({ muscle: ex.muscleGroup, status: projected });
    }
  }
  return warnings;
}

export function PlannerClient({ initialSchedule, exercises, countMap, recoveryMap }: Props) {
  const { templates, loaded, loadTemplates, deleteTemplate } = useTemplateStore();

  const [schedule, setSchedule] = useState<ScheduleRow[]>(initialSchedule);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTemplate, setEditTemplate] = useState<Template | undefined>();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [importPresetOpen, setImportPresetOpen] = useState(false);

  // Day picker sheet
  const [dayPickerDay, setDayPickerDay] = useState<number | null>(null);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);

  useEffect(() => {
    if (!loaded) loadTemplates();
  }, [loaded, loadTemplates]);

  function openDayPicker(day: number) {
    setDayPickerDay(day);
    setDayPickerOpen(true);
  }

  async function assignTemplate(day: number, templateId: string | null) {
    const db = createClient();

    if (templateId === null) {
      // Clear assignment
      await db
        .from("weekly_schedule")
        .delete()
        .eq("day_of_week", day);

      setSchedule((prev) => prev.filter((s) => s.dayOfWeek !== day));
    } else {
      const template = templates.find((t) => t.id === templateId);
      if (!template) return;

      const { error } = await db.from("weekly_schedule").upsert(
        { day_of_week: day, template_id: templateId },
        { onConflict: "user_id,day_of_week" }
      );

      if (error) {
        // Try insert approach — the upsert needs user_id from RLS
        const user = await getCurrentUser();
        if (!user) return;

        await db
          .from("weekly_schedule")
          .upsert(
            { user_id: user.id, day_of_week: day, template_id: templateId },
            { onConflict: "user_id,day_of_week" }
          );
      }

      setSchedule((prev) => {
        const filtered = prev.filter((s) => s.dayOfWeek !== day);
        return [
          ...filtered,
          { dayOfWeek: day, templateId, templateName: template.name },
        ];
      });
    }
    setDayPickerOpen(false);
  }

  async function handleDeleteTemplate(id: string) {
    await Promise.all(
      schedule
        .filter((s) => s.templateId === id)
        .map((s) => assignTemplate(s.dayOfWeek, null))
    );
    setDeleteId(null);
    try {
      await deleteTemplate(id);
      toast.success("Template deleted");
    } catch {
      toast.error("Failed to delete template");
    }
  }

  const templateForDelete = templates.find((t) => t.id === deleteId);
  const dayAssignment = (day: number) => schedule.find((s) => s.dayOfWeek === day);
  const todayDow = new Date().getDay();

  return (
    <Tabs defaultValue="schedule" className="p-4 pt-6 gap-4 lg:max-w-2xl lg:mx-auto">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Plan</h1>
        <TabsList>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
          <TabsTrigger value="exercises">Exercises</TabsTrigger>
        </TabsList>
      </header>

      <TabsContent value="schedule" className="space-y-6">

      {/* ── Weekly Schedule ── */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          This Week
        </h2>

        {/* Compact dot-row */}
        <div className="grid grid-cols-7 gap-1">
          {WEEK.map(({ label, day }) => {
            const assigned = dayAssignment(day);
            const isToday = day === todayDow;
            return (
              <button
                key={day}
                onClick={() => openDayPicker(day)}
                className="flex flex-col items-center gap-1.5 rounded-xl py-2.5 transition-colors hover:bg-muted/40 active:bg-muted/60"
              >
                <span
                  className={`text-xs font-semibold ${
                    isToday ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  {label[0]}
                </span>
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                    assigned
                      ? "bg-primary text-primary-foreground"
                      : isToday
                      ? "bg-muted ring-1 ring-primary/50"
                      : "bg-muted"
                  }`}
                >
                  {assigned && <Dumbbell className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Named assignment list */}
        {WEEK.some(({ day }) => dayAssignment(day)) && (
          <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-card">
            {WEEK.filter(({ day }) => dayAssignment(day)).map(({ label, day }) => {
              const assigned = dayAssignment(day)!;
              const template = templates.find((t) => t.id === assigned.templateId);
              const warnings = template ? getWarningMuscles(template, day, recoveryMap) : [];
              const hasWarning = warnings.length > 0;
              const hasDanger = warnings.some((w) => w.status === "overtrained");
              return (
                <button
                  key={day}
                  onClick={() => openDayPicker(day)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30"
                >
                  <span className="w-7 text-sm font-medium text-muted-foreground">
                    {label}
                  </span>
                  <span className="flex-1 truncate text-sm font-medium">
                    {assigned.templateName}
                  </span>
                  {hasWarning && (
                    <AlertTriangle
                      className={`h-3.5 w-3.5 shrink-0 ${hasDanger ? "text-red-400" : "text-amber-400"}`}
                    />
                  )}
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Templates ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Templates
          </h2>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="outline">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setImportPresetOpen(true)}>
                  <Download className="mr-2 h-4 w-4" />
                  Import preset
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : templates.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Calendar /></EmptyMedia>
              <EmptyTitle>No templates yet</EmptyTitle>
              <EmptyDescription>Create a template or import a preset to get started.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Create template
                </Button>
                <Button variant="outline" onClick={() => setImportPresetOpen(true)}>
                  <Download className="mr-2 h-4 w-4" />
                  Import preset
                </Button>
              </div>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="space-y-2">
            {templates.map((t) => {
              const muscleGroups = [
                ...new Set(t.exercises.map((e) => e.muscleGroup)),
              ].slice(0, 3);

              return (
                <Card key={t.id} className="overflow-hidden">
                  <CardContent className="flex items-start gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.exercises.length} exercise
                        {t.exercises.length !== 1 ? "s" : ""}
                        {muscleGroups.length > 0 && (
                          <span className="ml-1 capitalize">
                            · {muscleGroups.join(", ")}
                          </span>
                        )}
                      </p>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted/60">
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setEditTemplate(t);
                            setEditOpen(true);
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setDeleteId(t.id)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Import preset sheet */}
      <ImportPresetSheet
        open={importPresetOpen}
        onOpenChange={setImportPresetOpen}
        onImported={() => loadTemplates()}
      />

      {/* Create template sheet */}
      <CreateEditTemplateSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSaved={() => loadTemplates()}
      />

      {/* Edit template sheet */}
      <CreateEditTemplateSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        template={editTemplate}
        onSaved={() => loadTemplates()}
      />

      {/* Delete confirmation */}
      <AlertDialog
        open={deleteId !== null}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{templateForDelete?.name}&rdquo; will be removed from your
              schedule and cannot be recovered.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && handleDeleteTemplate(deleteId)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      </TabsContent>

      <TabsContent value="exercises">
        <ExerciseList exercises={exercises} countMap={countMap} />
      </TabsContent>

      {/* Day picker sheet */}
      <Sheet open={dayPickerOpen} onOpenChange={setDayPickerOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader className="mb-4">
            <SheetTitle>
              {dayPickerDay !== null ? DAYS[dayPickerDay] : "Pick day"} —
              Assign Template
            </SheetTitle>
          </SheetHeader>

          <div className="space-y-1.5 pb-2">
            {templates.map((t) => {
              const isAssigned =
                dayPickerDay !== null &&
                dayAssignment(dayPickerDay)?.templateId === t.id;

              return (
                <button
                  key={t.id}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                    isAssigned
                      ? "border-primary/40 bg-primary/10"
                      : "border-border/60 bg-card hover:border-primary/20 hover:bg-muted/40"
                  }`}
                  onClick={() =>
                    dayPickerDay !== null && assignTemplate(dayPickerDay, t.id)
                  }
                >
                  <div className="flex-1">
                    <p className="font-medium">{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.exercises.length} exercise
                      {t.exercises.length !== 1 ? "s" : ""}
                    </p>
                    {dayPickerDay !== null && (() => {
                      const warnings = getWarningMuscles(t, dayPickerDay, recoveryMap);
                      if (warnings.length === 0) return null;
                      const hasDanger = warnings.some((w) => w.status === "overtrained");
                      return (
                        <p className={`mt-0.5 text-xs capitalize ${hasDanger ? "text-red-400" : "text-amber-400"}`}>
                          ⚠ {warnings.map((w) => w.muscle).join(", ")} still recovering
                        </p>
                      );
                    })()}
                  </div>
                  {isAssigned && (
                    <Check className="h-4 w-4 shrink-0 text-primary" />
                  )}
                </button>
              );
            })}

            {dayPickerDay !== null && dayAssignment(dayPickerDay) && (
              <button
                className="mt-2 w-full rounded-xl border border-border/60 py-3 text-center text-sm text-muted-foreground hover:bg-muted/40"
                onClick={() =>
                  dayPickerDay !== null && assignTemplate(dayPickerDay, null)
                }
              >
                Clear (rest day)
              </button>
            )}

            {templates.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Create a template first
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </Tabs>
  );
}
