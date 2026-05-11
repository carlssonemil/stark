"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Search, Plus, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

type Exercise = {
  id: string;
  name: string;
  muscle_group: string;
  secondary_muscles: string[];
  equipment: string;
  is_default: boolean;
};

const MUSCLE_GROUPS = [
  "all",
  "back",
  "biceps",
  "calves",
  "cardio",
  "chest",
  "core",
  "forearms",
  "glutes",
  "hamstrings",
  "legs",
  "shoulders",
  "traps",
  "triceps",
];

const EQUIPMENT_TYPES = [
  "all",
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "smith_machine",
  "bodyweight",
  "kettlebell",
  "band",
  "other",
];

const createSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  muscle_group: z.string().min(1, "Select a muscle group"),
  equipment: z.string().min(1, "Select equipment type"),
});

type CreateValues = z.infer<typeof createSchema>;

function muscleColor(muscle: string): string {
  const map: Record<string, string> = {
    chest: "bg-red-500/10 text-red-400 border-red-500/20",
    back: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    shoulders: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    legs: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    hamstrings: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    glutes: "bg-pink-500/10 text-pink-400 border-pink-500/20",
    calves: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    biceps: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    triceps: "bg-teal-500/10 text-teal-400 border-teal-500/20",
    core: "bg-green-500/10 text-green-400 border-green-500/20",
  };
  return map[muscle] ?? "bg-muted text-muted-foreground border-border";
}

export function ExerciseList({
  exercises: initial,
  countMap = {},
}: {
  exercises: Exercise[];
  countMap?: Record<string, number>;
}) {
  const router = useRouter();
  const [exercises, setExercises] = useState(initial);
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("all");
  const [equipmentFilter, setEquipmentFilter] = useState("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    return exercises.filter((e) => {
      const matchQuery =
        !query ||
        e.name.toLowerCase().includes(query.toLowerCase()) ||
        e.muscle_group.toLowerCase().includes(query.toLowerCase());
      const matchMuscle =
        muscleFilter === "all" || e.muscle_group === muscleFilter;
      const matchEquipment =
        equipmentFilter === "all" || e.equipment === equipmentFilter;
      return matchQuery && matchMuscle && matchEquipment;
    });
  }, [exercises, query, muscleFilter, equipmentFilter]);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CreateValues>({ resolver: zodResolver(createSchema) });

  async function onCreateSubmit(values: CreateValues) {
    setCreating(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("exercises")
      .insert({
        name: values.name,
        muscle_group: values.muscle_group,
        equipment: values.equipment,
        is_default: false,
        created_by: user.id,
      })
      .select()
      .single();

    if (error) {
      toast.error("Failed to create exercise");
      setCreating(false);
      return;
    }

    setExercises((prev) => [data, ...prev]);
    toast.success(`"${values.name}" added`);
    reset();
    setSheetOpen(false);
    setCreating(false);
    router.refresh();
  }

  return (
    <div className="space-y-4 p-4 pt-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Exercises</h1>
          <p className="text-sm text-muted-foreground">
            {filtered.length} exercise{filtered.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus className="mr-1 h-4 w-4" />
              New
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl">
            <SheetHeader className="mb-4">
              <SheetTitle>Create custom exercise</SheetTitle>
            </SheetHeader>
            <form
              onSubmit={handleSubmit(onCreateSubmit)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="name">Exercise name</Label>
                <Input
                  id="name"
                  placeholder="e.g. Incline Hammer Curl"
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Primary muscle group</Label>
                <Select
                  onValueChange={(v) => setValue("muscle_group", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select muscle group" />
                  </SelectTrigger>
                  <SelectContent>
                    {MUSCLE_GROUPS.filter((m) => m !== "all").map((m) => (
                      <SelectItem key={m} value={m}>
                        {m.split('_').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.muscle_group && (
                  <p className="text-xs text-destructive">
                    {errors.muscle_group.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Equipment</Label>
                <Select onValueChange={(v) => setValue("equipment", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select equipment" />
                  </SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_TYPES.filter((e) => e !== "all").map((e) => (
                      <SelectItem key={e} value={e}>
                        {e.split('_').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.equipment && (
                  <p className="text-xs text-destructive">
                    {errors.equipment.message}
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={creating}>
                {creating ? "Creating…" : "Create exercise"}
              </Button>
            </form>
          </SheetContent>
        </Sheet>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search exercises…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        <Select value={muscleFilter} onValueChange={setMuscleFilter}>
          <SelectTrigger className="flex-1">
            <SelectValue placeholder="Muscle" />
          </SelectTrigger>
          <SelectContent>
            {MUSCLE_GROUPS.map((m) => (
              <SelectItem key={m} value={m}>
                {m === "all" ? "All muscles" : m.split('_').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={equipmentFilter} onValueChange={setEquipmentFilter}>
          <SelectTrigger className="flex-1">
            <SelectValue placeholder="Equipment" />
          </SelectTrigger>
          <SelectContent>
            {EQUIPMENT_TYPES.map((e) => (
              <SelectItem key={e} value={e}>
                {e === "all" ? "All equipment" : e.split('_').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Exercise list */}
      <div className="divide-y divide-border rounded-lg border">
        {filtered.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyTitle className="text-sm font-medium">No exercises found</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          filtered.map((exercise) => (
            <Link
              key={exercise.id}
              href={`/exercises/${exercise.id}`}
              className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50 active:bg-muted"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium">{exercise.name}</p>
                  {!exercise.is_default && (
                    <Badge variant="outline" className="shrink-0 text-xs">
                      Custom
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${muscleColor(exercise.muscle_group)}`}
                  >
                    {exercise.muscle_group}
                  </span>
                  <span className="text-xs capitalize text-muted-foreground">
                    {exercise.equipment.replace(/_/g, ' ')}
                  </span>
                  {countMap[exercise.id] ? (
                    <span className="text-xs text-muted-foreground/50">
                      · {countMap[exercise.id]}×
                    </span>
                  ) : null}
                </div>
              </div>
              <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
