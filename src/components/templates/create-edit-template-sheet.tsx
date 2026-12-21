"use client";

import { useState, useEffect, useMemo } from "react";
import { Loader, Minus, Plus, Search, Shuffle, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { createClient } from "@/lib/db/client";
import { fuzzySearch } from "@/lib/fuzzy-search";
import {
  useTemplateStore,
  type Template,
  type TemplateExerciseInput,
} from "@/stores/template-store";
import { useUserPreferences } from "@/contexts/user-preferences-context";

type Exercise = {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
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

function muscleColor(m: string) {
  return MUSCLE_COLOR[m] ?? "bg-muted text-muted-foreground";
}

type ExerciseToBuild = TemplateExerciseInput;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pass a template to edit; omit to create */
  template?: Template;
  onSaved?: () => void;
};

export function CreateEditTemplateSheet({
  open,
  onOpenChange,
  template,
  onSaved,
}: Props) {
  const { createTemplate, updateTemplate } = useTemplateStore();
  const { defaultRestSeconds } = useUserPreferences();

  const [name, setName] = useState("");
  const [exercisesToBuild, setExercisesToBuild] = useState<ExerciseToBuild[]>([]);
  const [randomizeOrder, setRandomizeOrder] = useState(false);
  const [saving, setSaving] = useState(false);

  // Exercise picker sub-sheet state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [query, setQuery] = useState("");
  const [pickerLoading, setPickerLoading] = useState(false);

  // Reset form when sheet opens
  useEffect(() => {
    if (open) {
      setName(template?.name ?? "");
      setRandomizeOrder(template?.randomizeOrder ?? false);
      setExercisesToBuild(
        template?.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          name: e.name,
          muscleGroup: e.muscleGroup,
          equipment: e.equipment,
          order: e.order,
          supersetGroup: e.supersetGroup,
          targetSets: e.targetSets,
          targetReps: e.targetReps,
          restSeconds: e.restSeconds,
        })) ?? []
      );
    }
  }, [open, template]);

  // Load exercises when picker opens
  useEffect(() => {
    if (!pickerOpen) {
      setQuery("");
      return;
    }
    async function load() {
      setPickerLoading(true);
      const db = createClient();
      const { data } = await db
        .from("exercises")
        .select("id, name, muscle_group, equipment")
        .order("name");
      setAllExercises(data ?? []);
      setPickerLoading(false);
    }
    load();
  }, [pickerOpen]);

  const filteredExercises = useMemo(() => {
    if (!query) return allExercises;
    return fuzzySearch(allExercises, query, (e) => [e.name, e.muscle_group]);
  }, [allExercises, query]);

  function addExercise(ex: Exercise) {
    setExercisesToBuild((prev) => [
      ...prev,
      {
        exerciseId: ex.id,
        name: ex.name,
        muscleGroup: ex.muscle_group,
        equipment: ex.equipment,
        order: prev.length,
        supersetGroup: null,
        targetSets: 3,
        targetReps: "8-12",
        restSeconds: defaultRestSeconds,
      },
    ]);
    setPickerOpen(false);
  }

  function removeExercise(idx: number) {
    setExercisesToBuild((prev) =>
      prev.filter((_, i) => i !== idx).map((e, i) => ({ ...e, order: i }))
    );
  }

  function changeTargetSets(idx: number, delta: number) {
    setExercisesToBuild((prev) =>
      prev.map((e, i) =>
        i === idx
          ? { ...e, targetSets: Math.max(1, Math.min(20, e.targetSets + delta)) }
          : e
      )
    );
  }

  async function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter a template name");
      return;
    }

    setSaving(true);
    const exercises = exercisesToBuild.map((e, i) => ({ ...e, order: i }));

    if (template) {
      try {
        await updateTemplate(template.id, trimmedName, exercises, randomizeOrder);
      } catch {
        toast.error("Failed to update template");
        setSaving(false);
        return;
      }
      toast.success("Template updated");
    } else {
      const created = await createTemplate(trimmedName, exercises, randomizeOrder);
      if (!created) {
        toast.error("Failed to create template");
        setSaving(false);
        return;
      }
      toast.success("Template created");
    }

    setSaving(false);
    onSaved?.();
    onOpenChange(false);
  }

  return (
    <>
      {/* Main sheet */}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="flex h-[92dvh] flex-col rounded-t-2xl"
        >
          <SheetHeader className="shrink-0 pb-2">
            <SheetTitle>
              {template ? "Edit Template" : "New Template"}
            </SheetTitle>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-4 overflow-hidden">
            {/* Name input */}
            <Input
              placeholder="Template name (e.g. Push Day)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="shrink-0"
            />

            {/* Exercise list */}
            <div className="flex-1 overflow-y-auto space-y-2">
              {exercisesToBuild.length === 0 && (
                <Empty className="border-0 py-10">
                  <EmptyHeader>
                    <EmptyTitle className="text-sm font-medium">No exercises yet</EmptyTitle>
                    <EmptyDescription>Add some below</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}

              {exercisesToBuild.map((ex, idx) => (
                <div
                  key={`${ex.exerciseId}-${idx}`}
                  className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{ex.name}</p>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium capitalize ${muscleColor(ex.muscleGroup)}`}
                    >
                      {ex.muscleGroup.replace(/_/g, " ")}
                    </span>
                  </div>

                  {/* Target sets control */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                      onClick={() => changeTargetSets(idx, -1)}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-medium tabular-nums">
                      {ex.targetSets}×
                    </span>
                    <button
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                      onClick={() => changeTargetSets(idx, 1)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    className="shrink-0 text-muted-foreground hover:text-destructive transition-colors"
                    onClick={() => removeExercise(idx)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Footer buttons */}
            <div className="shrink-0 space-y-2 border-t border-border/50 pt-3">
              <div className="flex items-center justify-between rounded-xl border border-border/60 bg-card px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Shuffle className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Randomize order</p>
                    <p className="text-xs text-muted-foreground">Shuffles exercises each session, keeping same-equipment together</p>
                  </div>
                </div>
                <Switch
                  checked={randomizeOrder}
                  onCheckedChange={setRandomizeOrder}
                />
              </div>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setPickerOpen(true)}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Exercise
              </Button>
              <Button
                className="w-full"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <Loader className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                {template ? "Save Changes" : "Create Template"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Exercise picker sub-sheet */}
      <Sheet open={pickerOpen} onOpenChange={setPickerOpen}>
        <SheetContent
          side="bottom"
          className="flex h-[80dvh] flex-col rounded-t-2xl"
        >
          <SheetHeader className="mb-3 shrink-0">
            <SheetTitle>Add exercise</SheetTitle>
          </SheetHeader>

          <div className="relative shrink-0">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search exercises…"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          {pickerLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="mt-2 flex-1 space-y-0.5 overflow-y-auto">
              {filteredExercises.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No exercises found
                </p>
              ) : (
                filteredExercises.map((ex) => (
                  <button
                    key={ex.id}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/50"
                    onClick={() => addExercise(ex)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{ex.name}</p>
                      <p className="text-xs capitalize text-muted-foreground">
                        {ex.equipment}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${muscleColor(ex.muscle_group)}`}
                    >
                      {ex.muscle_group}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
