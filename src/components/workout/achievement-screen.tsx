"use client";

import { useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { toast } from "sonner";

import { MainButton } from "@/components/stark/main-button";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { shareAchievement } from "@/lib/share-achievement";
import { cn } from "@/lib/utils";
import { achievementParts, type Achievement } from "@/lib/workout/achievements";

type AchievementScreenProps = {
  achievement: Achievement;
  /** Above the number, and on the shared image. */
  label: string;
  text: string;
  /** Closes the screen. */
  action: string;
  onClose: () => void;
};

/** Fills the whole screen with red. Nothing else in the app does, so you know it's something special. */
export function AchievementScreen({ achievement, label, text, action, onClose }: AchievementScreenProps) {
  const { weightUnit } = useUserPreferences();
  const content = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const [number, unit] = achievementParts(achievement, weightUnit);

  const share = async () => {
    if (!content.current) return;
    setSharing(true);
    try {
      await shareAchievement({ label, number, unit }, content.current);
    } catch {
      toast.error("Couldn't make the image. Try again.");
    }
    setSharing(false);
  };

  const rise = "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 motion-safe:fill-mode-both motion-safe:duration-500 ease-sheet";
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          ref={content}
          // The button would get a focus ring straight away.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            content.current?.focus();
          }}
          // Always the dark colours, so white on red looks the same in light mode
          className="dark fixed inset-0 z-50 overflow-y-auto bg-primary text-primary-foreground outline-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-500"
        >
          <div className="mx-auto flex min-h-full max-w-[480px] flex-col px-5 pt-[calc(28px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))]">
            <p className={cn("text-[19px] font-semibold tracking-[-0.02em]", rise)}>{label}</p>
            <div className="min-h-8 flex-1" />
            <Dialog.Title className={cn("font-semibold delay-150", rise)}>
              <span
                className={cn(
                  "-ml-[0.05em] block tracking-[-0.07em]",
                  number.length < 4 ? "text-[min(148px,40vw)]" : number.length < 6 ? "text-[min(120px,32vw)]" : "text-[min(72px,19vw)]",
                  "leading-[0.9]",
                )}
              >
                {number}
              </span>{" "}
              <span className="mt-4 block text-[min(34px,9.4vw)] leading-[1.1] tracking-[-0.045em] text-balance wrap-break-word">{unit}</span>
            </Dialog.Title>
            <Dialog.Description className={cn("mt-4 text-[17px] leading-[1.45] delay-300", rise)}>{text}</Dialog.Description>
            <div className="min-h-8 flex-1" />
            <MainButton className="bg-foreground text-background focus-visible:ring-offset-primary" onClick={onClose}>
              {action}
            </MainButton>
            <button
              type="button"
              disabled={sharing}
              onClick={share}
              className="mt-1.5 flex min-h-12 w-full items-center justify-center rounded-full text-[17px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
            >
              Share
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
