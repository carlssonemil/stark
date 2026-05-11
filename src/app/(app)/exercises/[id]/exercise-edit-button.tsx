"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MUSCLE_GROUPS = [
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

const TRACKING_TYPES = [
  { value: "weight_reps", label: "Weight & Reps" },
  { value: "duration", label: "Duration" },
  { value: "cardio", label: "Cardio (Duration + Distance)" },
];

const editSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  muscle_group: z.string().min(1, "Select a muscle group"),
  equipment: z.string().min(1, "Select equipment type"),
  tracking_type: z.string().min(1, "Select tracking type"),
});

type EditValues = z.infer<typeof editSchema>;

interface Props {
  exerciseId: string;
  defaultValues: EditValues;
}

export function ExerciseEditButton({ exerciseId, defaultValues }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues,
  });

  function onOpen() {
    reset(defaultValues);
    setOpen(true);
  }

  async function onSubmit(values: EditValues) {
    setSaving(true);
    const supabase = createClient();

    const { error } = await supabase
      .from("exercises")
      .update({
        name: values.name,
        muscle_group: values.muscle_group,
        equipment: values.equipment,
        tracking_type: values.tracking_type,
      })
      .eq("id", exerciseId);

    setSaving(false);

    if (error) {
      toast.error("Failed to save changes");
      return;
    }

    toast.success("Exercise updated");
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={onOpen}>
        <Pencil className="mr-1.5 h-3.5 w-3.5" />
        Edit
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader className="mb-4">
            <SheetTitle>Edit exercise</SheetTitle>
          </SheetHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Exercise name</Label>
              <Input id="edit-name" {...register("name")} />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Muscle group</Label>
                <Select
                  defaultValue={defaultValues.muscle_group}
                  onValueChange={(v) => setValue("muscle_group", v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select muscle group" />
                  </SelectTrigger>
                  <SelectContent>
                    {MUSCLE_GROUPS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m.charAt(0).toUpperCase() + m.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.muscle_group && (
                  <p className="text-xs text-destructive">{errors.muscle_group.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Equipment</Label>
                <Select
                  defaultValue={defaultValues.equipment}
                  onValueChange={(v) => setValue("equipment", v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select equipment" />
                  </SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_TYPES.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e.split('_').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.equipment && (
                  <p className="text-xs text-destructive">{errors.equipment.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Tracking type</Label>
              <Select
                defaultValue={defaultValues.tracking_type}
                onValueChange={(v) => setValue("tracking_type", v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select tracking type" />
                </SelectTrigger>
                <SelectContent>
                  {TRACKING_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.tracking_type && (
                <p className="text-xs text-destructive">{errors.tracking_type.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
