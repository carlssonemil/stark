"use client";

import { useState } from "react";
import { ChevronLeft, Loader } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { useTemplateStore, type TemplateExerciseInput } from "@/stores/template-store";
import {
  PRESET_CATEGORIES,
  PRESET_TEMPLATES,
  type PresetTemplate,
} from "@/lib/preset-templates";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
};

export function ImportPresetSheet({ open, onOpenChange, onImported }: Props) {
  const { createTemplate } = useTemplateStore();
  const [selected, setSelected] = useState<PresetTemplate | null>(null);
  const [importing, setImporting] = useState(false);

  function handleOpenChange(o: boolean) {
    if (!o) setSelected(null);
    onOpenChange(o);
  }

  async function handleImport(preset: PresetTemplate) {
    setImporting(true);
    try {
      const supabase = createClient();

      // Look up exercise IDs by name in one query
      const names = preset.exercises.map((e) => e.name);
      const { data: exercises, error } = await supabase
        .from("exercises")
        .select("id, name")
        .in("name", names);

      if (error || !exercises) {
        toast.error("Failed to load exercises");
        return;
      }

      const nameToId = Object.fromEntries(
        exercises.map((e: { id: string; name: string }) => [e.name, e.id])
      );

      const templateExercises: TemplateExerciseInput[] = preset.exercises
        .map((pe, idx) => {
          const exerciseId = nameToId[pe.name];
          if (!exerciseId) return null;
          const ex: TemplateExerciseInput = {
            exerciseId,
            name: pe.name,
            muscleGroup: "",
            equipment: "",
            order: idx,
            supersetGroup: null,
            targetSets: pe.targetSets,
            targetReps: pe.targetReps,
            restSeconds: pe.restSeconds,
          };
          return ex;
        })
        .filter((e): e is TemplateExerciseInput => e !== null);

      const result = await createTemplate(preset.name, templateExercises);
      if (!result) {
        toast.error("Failed to create template");
        return;
      }

      toast.success(`"${preset.name}" added to your templates`);
      handleOpenChange(false);
      onImported?.();
    } finally {
      setImporting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-2xl">
        <SheetHeader className="mb-4">
          {selected ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelected(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <SheetTitle className="flex-1 text-left">{selected.name}</SheetTitle>
            </div>
          ) : (
            <SheetTitle>Import Preset</SheetTitle>
          )}
        </SheetHeader>

        {selected ? (
          /* ── Preset detail view ── */
          <div className="space-y-4 pb-6">
            <p className="text-sm text-muted-foreground">{selected.description}</p>

            <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-card">
              {selected.exercises.map((ex, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-5 text-center text-xs font-medium text-muted-foreground/60">
                    {i + 1}
                  </span>
                  <div className="flex-1">
                    <p className="text-sm font-medium">{ex.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {ex.targetSets} sets · {ex.targetReps} reps ·{" "}
                      {ex.restSeconds >= 60
                        ? `${ex.restSeconds / 60} min`
                        : `${ex.restSeconds}s`}{" "}
                      rest
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Button
              className="w-full"
              onClick={() => handleImport(selected)}
              disabled={importing}
            >
              {importing ? (
                <Loader className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {importing ? "Importing…" : "Use this template"}
            </Button>
          </div>
        ) : (
          /* ── Preset list view ── */
          <div className="space-y-5 pb-6">
            {PRESET_CATEGORIES.map((category) => {
              const presets = PRESET_TEMPLATES.filter(
                (p) => p.category === category
              );
              return (
                <section key={category} className="space-y-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {category}
                  </h3>
                  <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60 bg-card">
                    {presets.map((preset) => (
                      <button
                        key={preset.id}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30"
                        onClick={() => setSelected(preset)}
                      >
                        <div className="flex-1 space-y-0.5">
                          <p className="text-sm font-medium">{preset.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {preset.description}
                          </p>
                        </div>
                        <Badge variant="secondary" className="shrink-0 tabular-nums">
                          {preset.exercises.length} exercises
                        </Badge>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
