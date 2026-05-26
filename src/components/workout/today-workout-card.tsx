"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Loader, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useWorkoutStore } from "@/stores/workout-store";
import { useUserPreferences } from "@/contexts/user-preferences-context";

type TodayExercise = { name: string; muscleGroup: string };

type Props = {
  templateId: string;
  templateName: string;
  exercises: TodayExercise[];
};

export function TodayWorkoutCard({ templateId, templateName, exercises }: Props) {
  const router = useRouter();
  const { startFromTemplate } = useWorkoutStore();
  const { defaultRestSeconds, progressionRepTarget } = useUserPreferences();
  const [starting, setStarting] = useState(false);

  async function handleStart() {
    setStarting(true);
    const sessionId = await startFromTemplate(templateId, defaultRestSeconds, progressionRepTarget);
    if (!sessionId) {
      toast.error("Failed to start workout");
      setStarting(false);
      return;
    }
    router.push(`/workout/${sessionId}`);
  }

  const preview = exercises.slice(0, 4);
  const overflow = exercises.length - 4;

  return (
    <Card className="ring-0 border border-primary/50 bg-primary/12">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-primary">Today's Workout</p>
            <p className="text-lg font-semibold">{templateName}</p>
          </div>
          <Zap className="mt-0.5 h-5 w-5 shrink-0 text-primary/60" />
        </div>

        {/* Exercise preview */}
        <div className="space-y-1">
          {preview.map((ex, i) => (
            <p key={i} className="text-sm text-muted-foreground">
              {ex.name}
            </p>
          ))}
          {overflow > 0 && (
            <p className="text-xs text-muted-foreground">
              +{overflow} more exercise{overflow !== 1 ? "s" : ""}
            </p>
          )}
        </div>

        <Button
          className="w-full"
          size="lg"
          onClick={handleStart}
          disabled={starting}
        >
          {starting ? (
            <Loader className="mr-2 h-5 w-5 animate-spin" />
          ) : (
            <Dumbbell className="mr-2 h-5 w-5" />
          )}
          {starting ? "Starting…" : "Start This Workout"}
        </Button>
      </CardContent>
    </Card>
  );
}
