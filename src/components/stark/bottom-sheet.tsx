"use client";

import type { ReactNode } from "react";
import { Dialog } from "radix-ui";

import { cn } from "@/lib/utils";

type BottomSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Muted text on the title's row. */
  aside?: ReactNode;
  /** Fills the screen's height. The children then scroll and pad the bottom themselves. */
  full?: boolean;
  children: ReactNode;
};

// What had focus on the page when a sheet opened. Shared, since one sheet can lead to another.
let opener: HTMLElement | null = null;

/** Slides up on a phone. From 1024px it's a centred dialog. */
export function BottomSheet({ open, onOpenChange, title, description, aside, full, children }: BottomSheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none!" />
        <Dialog.Content
          {...(description == null && { "aria-describedby": undefined })}
          // Focusing the first field would open the keyboard over the sheet.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const active = document.activeElement;
            if (active instanceof HTMLElement && !active.closest("[role=dialog]") && active !== document.body) opener = active;
            (e.currentTarget as HTMLElement).focus();
          }}
          // Without this, keyboard users would start over from the top of the page.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (!document.querySelector("[role=dialog][data-state=open]")) opener?.focus({ preventScroll: true });
          }}
          className={cn(
            "in-sheet no-scrollbar fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[91dvh] max-w-[640px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-sheet px-4 pt-5 pb-[calc(22px+env(safe-area-inset-bottom))] text-[16px] leading-[1.35] text-foreground outline-none",
            "ease-sheet data-open:animate-in data-open:duration-[320ms] data-open:slide-in-from-bottom data-closed:animate-out data-closed:duration-200 data-closed:slide-out-to-bottom motion-reduce:animate-none!",
            "lg:top-1/2 lg:bottom-auto lg:max-w-[480px] lg:-translate-y-1/2 lg:rounded-[28px] lg:pb-[22px]",
            "lg:data-open:fade-in-0 lg:data-open:slide-in-from-bottom-4 lg:data-closed:fade-out-0 lg:data-closed:slide-out-to-bottom-4",
            full && "flex h-[92dvh] max-h-none flex-col overflow-hidden pb-0 lg:h-[min(760px,88dvh)] lg:pb-0",
          )}
        >
          <div className="mb-3.5 px-1">
            <div className="flex items-baseline justify-between gap-3">
              <Dialog.Title className="min-w-0 text-[26px] leading-[1.15] font-semibold tracking-[-0.045em]">
                {title}
              </Dialog.Title>
              {aside != null && <span className="shrink-0 text-muted-foreground">{aside}</span>}
            </div>
            {description != null && (
              <Dialog.Description className="mt-1 text-muted-foreground">{description}</Dialog.Description>
            )}
          </div>
          {children}
          <Dialog.Close className="sr-only">Close</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
