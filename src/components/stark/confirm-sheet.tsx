"use client";

import { useState, type ReactNode } from "react";

import { BottomSheet } from "./bottom-sheet";
import { MainButton } from "./main-button";

type ConfirmSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  keepLabel: string;
  deleteLabel: string;
  /** Rejects if it failed. The sheet then stays open and says so. */
  onConfirm: () => Promise<void>;
};

export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  description,
  keepLabel,
  deleteLabel,
  onConfirm,
}: ConfirmSheetProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const change = (next: boolean) => {
    if (pending) return;
    setFailed(false);
    onOpenChange(next);
  };

  const confirm = async () => {
    setPending(true);
    setFailed(false);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      setFailed(true);
    }
    setPending(false);
  };

  return (
    <BottomSheet open={open} onOpenChange={change} title={title} description={description}>
      {failed && (
        <p role="alert" className="px-1 text-destructive">
          That didn&apos;t work. Check your connection and try again.
        </p>
      )}
      <MainButton tone="grey" className="mt-2" disabled={pending} onClick={() => change(false)}>
        {keepLabel}
      </MainButton>
      <button
        type="button"
        disabled={pending}
        onClick={confirm}
        className="mt-1.5 block h-12 w-full rounded-full text-center font-semibold text-destructive outline-none hover:bg-raised/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {deleteLabel}
      </button>
    </BottomSheet>
  );
}
