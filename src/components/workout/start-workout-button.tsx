"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Dumbbell, List, Loader } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { checkSession } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { useWorkoutStore } from "@/stores/workout-store";
import { useTemplateStore } from "@/stores/template-store";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

type View = "main" | "templates";

export function StartWorkoutButton({ variant = "default" }: { variant?: "default" | "outline" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("main");
  const [loading, setLoading] = useState<string | null>(null); // null | "blank" | templateId
  const { initSession, startFromTemplate } = useWorkoutStore();
  const { templates, loaded, loadTemplates } = useTemplateStore();
  const { defaultRestSeconds, progressionRepTarget } = useUserPreferences();

  // Load templates when dialog opens to template view
  useEffect(() => {
    if (open && view === "templates" && !loaded) {
      loadTemplates();
    }
  }, [open, view, loaded, loadTemplates]);

  function handleOpen() {
    setView("main");
    setOpen(true);
  }

  async function startBlank() {
    setLoading("blank");
    const check = await checkSession();
    if (check.status === "signed-out") {
      router.push("/auth/login");
      return;
    }
    if (check.status === "unavailable") {
      toast.error("Couldn't reach Stark. Check your connection and try again.");
      setLoading(null);
      return;
    }

    const supabase = createClient();
    const { data: session, error } = await supabase
      .from("workout_sessions")
      .insert({ user_id: check.user.id, status: "active" })
      .select("id")
      .single();

    if (error || !session) {
      toast.error("Failed to start workout");
      setLoading(null);
      return;
    }

    initSession((session as any).id);
    router.push(`/workout/${(session as any).id}`);
  }

  async function startTemplate(templateId: string) {
    setLoading(templateId);
    const sessionId = await startFromTemplate(templateId, defaultRestSeconds, progressionRepTarget);
    if (!sessionId) {
      toast.error("Failed to start workout");
      setLoading(null);
      return;
    }
    router.push(`/workout/${sessionId}`);
  }

  return (
    <>
      <Button className="w-full" size="lg" variant={variant} onClick={handleOpen}>
        <Dumbbell className="mr-2 h-5 w-5" />
        Start Workout
      </Button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setView("main");
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {view === "templates" ? "Choose Template" : "Start a Workout"}
            </DialogTitle>
          </DialogHeader>

          {view === "main" ? (
            <div className="space-y-2 pt-2">
              <Button
                className="h-14 w-full text-base"
                onClick={startBlank}
                disabled={loading !== null}
              >
                {loading === "blank" ? (
                  <Loader className="mr-2 h-5 w-5 animate-spin" />
                ) : (
                  <Dumbbell className="mr-2 h-5 w-5" />
                )}
                Blank Workout
              </Button>
              <Button
                variant="outline"
                className="h-14 w-full text-base"
                disabled={loading !== null}
                onClick={() => {
                  if (!loaded) loadTemplates();
                  setView("templates");
                }}
              >
                <List className="mr-2 h-5 w-5" />
                Choose Template
              </Button>
            </div>
          ) : (
            <div className="max-h-[60dvh] space-y-1.5 overflow-y-auto pt-2">
              {!loaded ? (
                <div className="flex justify-center py-8">
                  <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : templates.length === 0 ? (
                <Empty className="border-0 py-8">
                  <EmptyHeader>
                    <EmptyTitle className="text-base">No templates yet</EmptyTitle>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/planner" onClick={() => setOpen(false)}>
                        Create one in the Planner
                      </Link>
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : (
                templates.map((t) => (
                  <button
                    key={t.id}
                    className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 text-left transition-colors hover:bg-muted/40 disabled:opacity-50"
                    disabled={loading !== null}
                    onClick={() => startTemplate(t.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.exercises.length} exercise
                        {t.exercises.length !== 1 ? "s" : ""}
                      </p>
                    </div>
                    {loading === t.id ? (
                      <Loader className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

