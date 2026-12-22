import type { ReactNode } from "react";

type StepLayoutProps = {
  children: ReactNode;
  /** A line or two above the button. Its space is kept when it's empty. */
  note?: ReactNode;
  button: ReactNode;
};

/** The big thing in the middle, and the main button at the bottom. */
export function StepLayout({ children, note, button }: StepLayoutProps) {
  return (
    <>
      <div className="flex flex-1 flex-col justify-center py-3">{children}</div>
      <div className="mb-3.5 flex min-h-11 shrink-0 flex-col items-center justify-end text-center text-[15px] text-muted-foreground">
        {note}
      </div>
      {button}
    </>
  );
}
