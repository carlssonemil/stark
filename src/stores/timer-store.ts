import { create } from "zustand";
import { persist } from "zustand/middleware";
import { NOTIF_TITLE, NOTIF_BODY } from "@/lib/rest-timer-notification";

const MAX_NOTIF_BODY_LENGTH = 120;

function postToSW(message: object) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(message));
}

function scheduleSwNotif(endsAt: number, body: string) {
  postToSW({ type: "SCHEDULE_NOTIFICATION", endsAt, title: NOTIF_TITLE, body });
}

function cancelSwNotif() {
  postToSW({ type: "CANCEL_NOTIFICATION" });
}

function schedulePushNotif(endsAt: number, body: string) {
  if (typeof window === "undefined") return;
  fetch("/api/push/schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endsAt, body }),
  }).catch(() => {});
}

function cancelPushNotif() {
  if (typeof window === "undefined") return;
  fetch("/api/push/cancel", { method: "POST" }).catch(() => {});
}

type TimerState = {
  isRunning: boolean;
  duration: number;
  remaining: number;
  endsAt: number | null; // epoch ms when the timer will finish
  sessionExerciseId: string | null;
  notifBody: string;
};

type TimerActions = {
  start: (duration: number, sessionExerciseId?: string, notifBody?: string) => void;
  pause: () => void;
  resume: () => void;
  skip: () => void;
  addTime: (seconds: number) => void;
  sync: () => void; // recalculate remaining from wall-clock time
  reset: () => void;
};

const initialState: TimerState = {
  isRunning: false,
  duration: 0,
  remaining: 0,
  endsAt: null,
  sessionExerciseId: null,
  notifBody: NOTIF_BODY,
};

export const useTimerStore = create<TimerState & TimerActions>()(
  persist(
    (set, get) => ({
  ...initialState,

  start: (duration, sessionExerciseId, notifBody) => {
    const endsAt = Date.now() + duration * 1000;
    const body = (notifBody ?? NOTIF_BODY).slice(0, MAX_NOTIF_BODY_LENGTH);
    scheduleSwNotif(endsAt, body);
    schedulePushNotif(endsAt, body);
    set({ isRunning: true, duration, remaining: duration, endsAt, sessionExerciseId: sessionExerciseId ?? null, notifBody: body });
  },

  pause: () => {
    cancelSwNotif();
    cancelPushNotif();
    set((state) => ({ isRunning: false, endsAt: null, remaining: state.remaining }));
  },

  resume: () => {
    set((state) => {
      const endsAt = Date.now() + state.remaining * 1000;
      scheduleSwNotif(endsAt, state.notifBody);
      schedulePushNotif(endsAt, state.notifBody);
      return { isRunning: true, endsAt };
    });
  },

  skip: () => {
    cancelSwNotif();
    cancelPushNotif();
    set({ isRunning: false, remaining: 0, endsAt: null });
  },

  reset: () => {
    cancelSwNotif();
    cancelPushNotif();
    set(initialState);
  },

  addTime: (seconds) =>
    set((state) => {
      const newRemaining = Math.max(0, state.remaining + seconds);
      const newEndsAt = state.isRunning ? Date.now() + newRemaining * 1000 : state.endsAt;
      if (state.isRunning && newEndsAt) {
        scheduleSwNotif(newEndsAt, state.notifBody);
        schedulePushNotif(newEndsAt, state.notifBody);
      }
      return {
        remaining: newRemaining,
        duration: Math.max(state.duration, newRemaining),
        endsAt: newEndsAt,
      };
    }),

  sync: () => {
    const { isRunning, endsAt } = get();
    if (!isRunning || endsAt === null) return;
    const remaining = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
    set({ remaining, isRunning: remaining > 0, ...(remaining === 0 && { endsAt: null }) });
  },
    }),
    {
      name: "rest-timer",
      onRehydrateStorage: () => (state) => {
        if (state?.isRunning && state.endsAt && state.endsAt > Date.now()) {
          scheduleSwNotif(state.endsAt, state.notifBody);
          schedulePushNotif(state.endsAt, state.notifBody);
        }
      },
    }
  )
);

