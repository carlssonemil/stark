"use client";

import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

import { SegmentBar } from "@/components/stark/segment-bar";

const STEPS = 3;

type StepProps = {
  number: number;
  title: string;
  text?: string;
  onBack?: () => void;
  footer: ReactNode;
  children?: ReactNode;
};

/** One question on a screen of its own. */
export function Step({ number, title, text, onBack, footer, children }: StepProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-5 pt-[calc(24px+env(safe-area-inset-top))] pb-6">
      <SegmentBar
        label={`Step ${number} of ${STEPS}`}
        segments={Array.from({ length: STEPS }, (_, i) => ({ done: i < number ? 1 : 0 }))}
      />
      <div className="flex h-[52px] shrink-0 items-center">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="-ml-1.5 inline-flex h-11 items-center gap-0.5 rounded-lg pr-3 font-medium outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft aria-hidden className="size-[22px]" />
            Back
          </button>
        )}
      </div>
      <h1 className="text-[min(46px,12vw)] font-semibold tracking-[-0.055em] leading-[1.05]">{title}</h1>
      {text && <p className="mt-3.5 text-[17px] leading-[1.45]">{text}</p>}
      <div className="flex flex-1 flex-col justify-center py-6">{children}</div>
      {footer}
    </main>
  );
}

export function SecondButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="mt-1.5 block h-12 w-full shrink-0 rounded-full text-center font-medium outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      {children}
    </button>
  );
}
