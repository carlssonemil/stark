"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useUserPreferences } from "@/contexts/user-preferences-context";
import { checkSession } from "@/lib/auth/browser-session";
import { startEmpty, startTemplate } from "@/lib/workout/start";

/** Starts a workout and opens it. `starting` is a template's id, or "empty". */
export function useStartWorkout() {
  const router = useRouter();
  const { defaultRestSeconds, progressionRepTarget } = useUserPreferences();
  const [starting, setStarting] = useState<string | null>(null);
  // State changes too late to stop a double tap.
  const busy = useRef(false);

  const start = async (what: "empty" | { templateId: string }) => {
    if (busy.current) return;
    busy.current = true;
    setStarting(what === "empty" ? what : what.templateId);
    try {
      const id =
        what === "empty"
          ? await startEmpty()
          : await startTemplate(what.templateId, { restSeconds: defaultRestSeconds, repTarget: progressionRepTarget });
      // An empty workout begins with picking exercises.
      router.push(`/workout/${id}${what === "empty" ? "?pick=1" : ""}`);
    } catch {
      if ((await checkSession()).status === "signed-out") router.push("/auth/login");
      else toast.error("Couldn't start the workout. Check your connection and try again.");
      busy.current = false;
      setStarting(null);
    }
  };

  return { starting, start };
}
