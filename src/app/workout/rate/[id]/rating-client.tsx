"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { MainButton } from "@/components/stark/main-button";
import { RatingBars } from "@/components/stark/rating-bars";
import { SegmentBar } from "@/components/stark/segment-bar";
import { createClient } from "@/lib/db/client";
import { RATING_WORDS } from "@/lib/format";
import { cn } from "@/lib/utils";

type RatingClientProps = {
  sessionId: string;
  /** Where to go afterwards. */
  next: string;
  /** What was saved before, when changing it. */
  rating: number | null;
  note: string | null;
  segments: { done: number }[];
};

export function RatingClient({ sessionId, next, rating: saved, note: savedNote, segments }: RatingClientProps) {
  const router = useRouter();
  const [rating, setRating] = useState(saved);
  const [note, setNote] = useState(savedNote ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    // The query is only sent once it's awaited.
    const { error } = await createClient()
      .from("workout_sessions")
      .update({ rating, rating_comment: note.trim() || null })
      .eq("id", sessionId);
    if (error) {
      toast.error("Couldn't save your rating. Check your connection and try again.");
      setSaving(false);
      return;
    }
    router.replace(next);
  };

  return (
    <main className="no-scrollbar flex h-full flex-col overflow-y-auto px-5 pt-[calc(24px+env(safe-area-inset-top))] pb-6">
      <SegmentBar label="What you finished" segments={segments} />
      <div className="min-h-4 flex-1" />
      {/* Fixed heights, so the bars stay where they are when you tap one */}
      <div className="mb-[26px] flex h-[72px] shrink-0 items-end">
        <h1
          aria-live="polite"
          className={cn(
            "font-semibold tracking-[-0.055em]",
            rating === null ? "text-[min(50px,12.8vw)]" : "text-[min(68px,18vw)]",
            // Last, because a text size after it would remove it
            "leading-none",
          )}
        >
          {rating === null ? "How did it feel?" : RATING_WORDS[rating - 1]}
        </h1>
      </div>
      <RatingBars value={rating} size="large" onChange={setRating} />
      <div className="min-h-4 flex-1" />
      <div className="flex h-[156px] shrink-0 flex-col justify-end">
        {rating === null ? (
          <button
            type="button"
            onClick={() => router.replace(next)}
            className="min-h-14 rounded-full font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            Skip
          </button>
        ) : (
          <>
            <textarea
              aria-label="Note"
              placeholder="Add a note"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-0 flex-1 resize-none rounded-[20px] bg-secondary px-4 py-3 text-[16px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
            <MainButton className="mt-3.5" pending={saving} onClick={save}>
              {saved === null ? "Continue" : "Save changes"}
            </MainButton>
          </>
        )}
      </div>
    </main>
  );
}
