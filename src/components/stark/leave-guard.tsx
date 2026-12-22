"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ConfirmSheet } from "./confirm-sheet";

/**
 * Asks before you leave a page with unsaved changes: with a link, the back
 * button or by closing the tab. Render `sheet`, and use `leave` to go away.
 * `home` is where the back button leads.
 */
export function useLeaveGuard(changed: boolean, home: string) {
  const router = useRouter();
  /** Where you were going when it asked. */
  const [target, setTarget] = useState<string | null>(null);
  /** An extra step in the browser's history, so going back doesn't leave yet. */
  const extraStep = useRef(false);
  const leaving = useRef(false);

  const addStep = () => {
    if (extraStep.current) return;
    window.history.pushState(null, "");
    extraStep.current = true;
  };

  const goNow = (href: string) => {
    leaving.current = true;
    if (!extraStep.current) return router.replace(href);
    extraStep.current = false;
    window.addEventListener("popstate", () => router.replace(href), { once: true });
    window.history.back();
  };

  useEffect(() => {
    if (changed) addStep();

    const onBack = () => {
      if (leaving.current) return;
      extraStep.current = false;
      if (changed) setTarget(home);
      else window.history.back();
    };
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      if (!changed || !link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      setTarget(link.getAttribute("href"));
    };
    const onClose = (e: BeforeUnloadEvent) => {
      if (changed) e.preventDefault();
    };
    window.addEventListener("popstate", onBack);
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onClose);
    return () => {
      window.removeEventListener("popstate", onBack);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onClose);
    };
  }, [changed, home]);

  const sheet = (
    <ConfirmSheet
      open={target !== null}
      onOpenChange={() => {
        setTarget(null);
        if (changed && !leaving.current) addStep();
      }}
      title="Leave without saving?"
      description="Your changes will be lost."
      keepLabel="Keep editing"
      deleteLabel="Leave without saving"
      onConfirm={async () => goNow(target ?? home)}
    />
  );

  return {
    sheet,
    /** Goes away, and asks first when something changed. */
    leave: (href: string) => (changed ? setTarget(href) : goNow(href)),
    /** Goes away without asking, for after saving. */
    goNow,
  };
}
