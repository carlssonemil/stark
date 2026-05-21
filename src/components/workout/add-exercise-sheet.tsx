"use client";

import { useState, useEffect, useMemo } from "react";
import { Loader, Search, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { useWorkoutStore } from "@/stores/workout-store";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

const MUSCLE_GROUPS = [
  "back", "biceps", "calves", "cardio", "chest",
  "core", "forearms", "glutes", "hamstrings", "legs",
  "shoulders", "traps", "triceps",
];
const EQUIPMENT_TYPES = [
  "barbell", "dumbbell", "cable", "machine", "smith_machine",
  "bodyweight", "kettlebell", "band", "other",
];

type Exercise = {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
  tracking_type: string;
};

function muscleColor(muscle: string): string {
  const map: Record<string, string> = {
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
  return map[muscle] ?? "bg-muted text-muted-foreground";
}

type Props = {
  /** Uncontrolled: render a trigger element */
  children?: React.ReactNode;
  /** Controlled: drive open state externally */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** "add" (default) adds to workout; "swap" calls onSelect */
  mode?: "add" | "swap";
  /** Pre-sort exercises matching this muscle group to the top (swap mode) */
  filterMuscleGroup?: string;
  onSelect?: (exercise: Exercise) => void;
};

export function AddExerciseSheet({
  children,
  open: controlledOpen,
  onOpenChange: controlledOnChange,
  mode = "add",
  filterMuscleGroup,
  onSelect,
}: Props) {
  const isControlled = controlledOpen !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = isControlled ? controlledOpen! : internalOpen;
  const setIsOpen = isControlled
    ? (v: boolean) => controlledOnChange?.(v)
    : setInternalOpen;

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  // Create exercise inline form
  const [creating, setCreating] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createMuscle, setCreateMuscle] = useState("");
  const [createEquipment, setCreateEquipment] = useState("");
  const [createTrackingType, setCreateTrackingType] = useState<'weight_reps' | 'duration' | 'cardio'>('weight_reps');
  const [saving, setSaving] = useState(false);

  const { addExercise } = useWorkoutStore();
  const { defaultRestSeconds } = useUserPreferences();

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setMuscleFilter("all");
      setCreating(false);
      setCreateName("");
      setCreateMuscle("");
      setCreateEquipment("");
      setCreateTrackingType('weight_reps');
    }

    async function load() {
      setLoading(true);
      const supabase = createClient();
      const [{ data }, { data: seRows }] = await Promise.all([
        supabase.from("exercises").select("id, name, muscle_group, equipment, tracking_type").order("name"),
        supabase.rpc("get_exercise_session_counts"),
      ]);
      setExercises(data ?? []);
      const map: Record<string, number> = {};
      for (const row of (seRows ?? []) as any[]) {
        map[row.exercise_id] = row.session_count;
      }
      setCounts(map);
      setLoading(false);
    }
    load();
  }, [isOpen]);

  const muscles = useMemo(
    () => ["all", ...Array.from(new Set(exercises.map((e) => e.muscle_group))).sort()],
    [exercises]
  );

  const filtered = useMemo(() => {
    let list = exercises;

    // In swap mode: put same-muscle exercises first
    if (mode === "swap" && filterMuscleGroup) {
      const same = list.filter((e) => e.muscle_group === filterMuscleGroup);
      const rest = list.filter((e) => e.muscle_group !== filterMuscleGroup);
      list = [...same, ...rest];
    }

    if (muscleFilter !== "all") {
      list = list.filter((e) => e.muscle_group === muscleFilter);
    }

    if (query) {
      const q = query.toLowerCase();
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.muscle_group.toLowerCase().includes(q) ||
          e.equipment.toLowerCase().includes(q)
      );
    }

    return list;
  }, [exercises, query, muscleFilter, mode, filterMuscleGroup]);

  async function handleSelect(exercise: Exercise) {
    if (mode === "swap") {
      onSelect?.(exercise);
      return;
    }

    setAdding(exercise.id);
    await addExercise({
      id: exercise.id,
      name: exercise.name,
      muscle_group: exercise.muscle_group,
      equipment: exercise.equipment,
    }, defaultRestSeconds);
    toast.success(`${exercise.name} added`);
    setIsOpen(false);
    setAdding(null);
  }

  async function handleCreate() {
    if (!createName.trim() || !createMuscle || !createEquipment) {
      toast.error("Fill in all fields");
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("exercises")
        .insert({
          name: createName.trim(),
          muscle_group: createMuscle,
          equipment: createEquipment,
          tracking_type: createTrackingType,
          is_default: false,
          created_by: user.id,
        })
        .select("id, name, muscle_group, equipment, tracking_type")
        .single();

      if (error) throw error;

      // Add to local list and immediately select it
      setExercises((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
      setCreating(false);
      setCreateName("");
      setCreateMuscle("");
      setCreateEquipment("");
      setCreateTrackingType('weight_reps');
      toast.success(`${data.name} created`);
      await handleSelect(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create exercise";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  const content = (
    <SheetContent side="bottom" showCloseButton={false} className="flex h-[92dvh] flex-col overflow-hidden rounded-t-2xl">
      <SheetHeader className="mb-3 shrink-0">
        <div className="flex items-center justify-between">
          <SheetTitle>
            {mode === "swap" ? "Swap exercise" : "Add exercise"}
          </SheetTitle>
          <div className="flex items-center gap-1">
            {!creating && (
              <button
                onClick={() => setCreating(true)}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            )}
            <SheetClose asChild>
              <button className="rounded-sm p-1 text-muted-foreground opacity-70 transition-opacity hover:opacity-100">
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </button>
            </SheetClose>
          </div>
        </div>
      </SheetHeader>

      {/* Inline create form */}
      {creating && (
        <div className="mb-3 shrink-0 space-y-2 rounded-xl border border-border/60 bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">New exercise</p>
            <button onClick={() => setCreating(false)} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
          <Input
            placeholder="Exercise name"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            autoFocus
          />
          <div className="grid grid-cols-2 gap-2">
            <Select value={createMuscle} onValueChange={setCreateMuscle}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Muscle group" />
              </SelectTrigger>
              <SelectContent>
                {MUSCLE_GROUPS.map((m) => (
                  <SelectItem key={m} value={m} className="capitalize">
                    {m.replace(/_/g, " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={createEquipment} onValueChange={setCreateEquipment}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Equipment" />
              </SelectTrigger>
              <SelectContent>
                {EQUIPMENT_TYPES.map((eq) => (
                  <SelectItem key={eq} value={eq} className="capitalize">
                    {eq.replace(/_/g, ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Select value={createTrackingType} onValueChange={(v) => setCreateTrackingType(v as 'weight_reps' | 'duration' | 'cardio')}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Tracking type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="weight_reps">Weight &amp; Reps</SelectItem>
              <SelectItem value="duration">Duration (time-based)</SelectItem>
              <SelectItem value="cardio">Cardio (duration / distance)</SelectItem>
            </SelectContent>
          </Select>
          <Button
            className="w-full"
            size="sm"
            onClick={handleCreate}
            disabled={saving || !createName.trim() || !createMuscle || !createEquipment}
          >
            {saving ? <Loader className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
            {saving ? "Creating…" : "Create & add"}
          </Button>
        </div>
      )}

      <div className="relative shrink-0">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search exercises…"
          className="pl-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus={!creating}
        />
      </div>

      {!loading && muscles.length > 1 && (
        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto pt-2 pb-1">
          {muscles.map((m) => (
            <button
              key={m}
              onClick={() => setMuscleFilter(m)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                muscleFilter === m
                  ? "bg-primary/20 text-primary"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted"
              }`}
            >
              {m === "all" ? "All" : m.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="mt-2 flex-1 space-y-0.5 overflow-y-auto">
          {mode === "swap" && filterMuscleGroup && !query && (
            <p className="px-1 pb-1 text-xs text-muted-foreground">
              Same muscle group shown first
            </p>
          )}

          {filtered.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyTitle className="text-sm font-medium">No exercises found</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            filtered.map((exercise) => (
              <button
                key={exercise.id}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/50 disabled:opacity-50"
                onClick={() => handleSelect(exercise)}
                disabled={adding === exercise.id}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{exercise.name}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {exercise.equipment.replace(/_/g, ' ')}{counts[exercise.id] ? ` · ${counts[exercise.id]}×` : ""}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${muscleColor(exercise.muscle_group)}`}
                >
                  {exercise.muscle_group}
                </span>
                {adding === exercise.id && (
                  <Loader className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                )}
              </button>
            ))
          )}
        </div>
      )}
    </SheetContent>
  );

  if (isControlled) {
    return (
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        {content}
      </Sheet>
    );
  }

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      {children && <SheetTrigger asChild>{children}</SheetTrigger>}
      {content}
    </Sheet>
  );
}
