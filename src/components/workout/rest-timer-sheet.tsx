"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useTimerStore } from "@/stores/timer-store";
import { NOTIF_TITLE, NOTIF_BODY } from "@/lib/rest-timer-notification";

const SIZE = 128;
const STROKE = 10;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

const MINI = 32;
const MINI_STROKE = 3;
const MINI_R = (MINI - MINI_STROKE) / 2;
const MINI_CIRC = 2 * Math.PI * MINI_R;

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function RestTimerSheet() {
  const { isRunning, remaining, duration, endsAt, addTime, skip, sync, reset } = useTimerStore();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [expanded, setExpanded] = useState(false);

  const isActive = isRunning || (remaining > 0 && remaining < duration);
  const progress = duration > 0 ? remaining / duration : 0;
  const dashOffset = CIRCUMFERENCE * (1 - progress);
  const miniDashOffset = MINI_CIRC * (1 - progress);

  // Auto-open sheet whenever a new timer becomes active
  useEffect(() => {
    if (isActive) setExpanded(true);
  }, [isActive]);

  // Drive the countdown
  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(sync, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning, sync]);

  // Resync from wall-clock time when screen wakes up or on first mount
  useEffect(() => {
    sync();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [sync]);

  // Notify + auto-dismiss when countdown reaches zero naturally (not when skipped)
  useEffect(() => {
    if (remaining === 0 && duration > 0 && !isRunning && endsAt !== null) {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        const payload = { title: NOTIF_TITLE, body: NOTIF_BODY };
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.ready.then((reg) =>
            reg.showNotification(payload.title, {
              body: payload.body,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: "rest-timer",
            })
          );
        } else {
          new Notification(payload.title, { body: payload.body, icon: "/icons/icon-192.png", tag: "rest-timer" } as NotificationOptions);
        }
      }
      const t = setTimeout(reset, 600);
      return () => clearTimeout(t);
    }
  }, [remaining, duration, isRunning, endsAt, reset]);

  if (!isActive) return null;

  // ── Collapsed floating pill ────────────────────────────────────────────────
  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-border/60 bg-background/95 px-4 py-2 shadow-lg backdrop-blur-sm transition-colors hover:bg-muted active:scale-95"
      >
        <svg
          width={MINI}
          height={MINI}
          viewBox={`0 0 ${MINI} ${MINI}`}
          className="-rotate-90 shrink-0"
        >
          <circle
            cx={MINI / 2} cy={MINI / 2} r={MINI_R}
            fill="none" stroke="currentColor" strokeWidth={MINI_STROKE}
            className="text-muted/30"
          />
          <circle
            cx={MINI / 2} cy={MINI / 2} r={MINI_R}
            fill="none" stroke="currentColor" strokeWidth={MINI_STROKE}
            strokeDasharray={MINI_CIRC} strokeDashoffset={miniDashOffset}
            strokeLinecap="round"
            className="text-primary transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        </svg>
        <span className="font-mono text-base font-bold tabular-nums">
          {formatTime(remaining)}
        </span>
        <span className="text-xs text-muted-foreground">rest</span>
      </button>
    );
  }

  // ── Expanded sheet ─────────────────────────────────────────────────────────
  return (
    <Sheet open={expanded} onOpenChange={(v) => { if (!v) setExpanded(false); }}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader className="sr-only">
          <SheetTitle>Rest timer</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col items-center gap-6 py-4">
          <p className="text-sm font-medium text-muted-foreground">Rest timer</p>

          <div className="relative">
            <svg
              width={SIZE} height={SIZE}
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="-rotate-90"
            >
              <circle
                cx={SIZE / 2} cy={SIZE / 2} r={R}
                fill="none" stroke="currentColor" strokeWidth={STROKE}
                className="text-muted/30"
              />
              <circle
                cx={SIZE / 2} cy={SIZE / 2} r={R}
                fill="none" stroke="currentColor" strokeWidth={STROKE}
                strokeDasharray={CIRCUMFERENCE} strokeDashoffset={dashOffset}
                strokeLinecap="round"
                className="text-primary transition-[stroke-dashoffset] duration-1000 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-mono text-3xl font-bold tabular-nums">
                {formatTime(remaining)}
              </span>
            </div>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" size="sm" onClick={() => addTime(-30)}>−30s</Button>
            <Button variant="outline" size="sm" onClick={skip}>Skip</Button>
            <Button variant="outline" size="sm" onClick={() => addTime(30)}>+30s</Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
