"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const RATINGS: { value: number; emoji: string; label: string }[] = [
  { value: 1, emoji: "😫", label: "Terrible" },
  { value: 2, emoji: "😕", label: "Bad" },
  { value: 3, emoji: "😐", label: "Okay" },
  { value: 4, emoji: "🙂", label: "Good" },
  { value: 5, emoji: "💪", label: "Amazing" },
];

export function RatingClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(skipRating = false) {
    setSaving(true);
    const supabase = createClient();

    if (!skipRating && rating !== null) {
      const { error } = await supabase
        .from("workout_sessions")
        .update({
          rating,
          rating_comment: comment.trim() || null,
        })
        .eq("id", sessionId);

      if (error) {
        toast.error("Failed to save rating");
        setSaving(false);
        return;
      }
    }

    router.push(`/workout/summary/${sessionId}`);
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold">How was the workout?</h1>
          <p className="text-sm text-muted-foreground">
            Rate your session to track how training feels over time
          </p>
        </div>

        {/* Emoji rating */}
        <div className="flex items-center justify-between gap-2">
          {RATINGS.map((r) => (
            <button
              key={r.value}
              className={`flex flex-col items-center gap-1 rounded-xl p-2 transition-all ${
                rating === r.value
                  ? "scale-110 bg-primary/10"
                  : "opacity-60 hover:opacity-100 hover:scale-105"
              }`}
              onClick={() => setRating(r.value)}
            >
              <span className="text-4xl">{r.emoji}</span>
              <span className="text-xs text-muted-foreground">{r.label}</span>
            </button>
          ))}
        </div>

        {/* Optional comment */}
        {rating !== null && (
          <textarea
            placeholder="Add a note… (optional)"
            className="min-h-[80px] w-full resize-none rounded-xl border border-border bg-card px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        )}

        <div className="space-y-2">
          <Button
            className="w-full"
            size="lg"
            disabled={rating === null || saving}
            onClick={() => handleSubmit(false)}
          >
            {saving ? <Loader className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save &amp; continue
          </Button>
          <Button
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={() => handleSubmit(true)}
            disabled={saving}
          >
            Skip
          </Button>
        </div>
      </div>
    </div>
  );
}
