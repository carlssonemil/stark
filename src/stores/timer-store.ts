import { create } from "zustand";
import { persist } from "zustand/middleware";
import { NOTIF_TITLE, NOTIF_BODY } from "@/lib/rest-timer-notification";

const MAX_NOTIF_BODY_LENGTH = 120;
const REQUEST_TIMEOUT_MS = 8000;

function postToSW(message: object) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(message));
}

// One request at a time: a cancel overtaking the schedule it follows would
// leave the alert on, and the other way around would lose it.
let lastRequest: Promise<unknown> = Promise.resolve();

function postToServer(path: string, body?: object) {
  if (typeof window === "undefined") return;
  lastRequest = lastRequest.then(() =>
    fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).catch(() => {})
  );
}

function scheduleAlert(endsAt: number, body: string) {
  const notificationId = crypto.randomUUID();
  postToSW({ type: "SCHEDULE_NOTIFICATION", endsAt, title: NOTIF_TITLE, body, notificationId });
  postToServer("/api/push/schedule", { endsAt, body, notificationId });
}

function cancelAlert() {
  postToSW({ type: "CANCEL_NOTIFICATION" });
  postToServer("/api/push/cancel");
}

type RestState = {
  isRunning: boolean;
  duration: number;
  remaining: number;
  endsAt: number | null; // epoch ms when the timer will finish
  /** The exercise that is resting. Looking at another one doesn't change it. */
  sessionExerciseId: string | null;
  notifBody: string;
};

type TimerState = RestState & {
  /** The exercise whose rest just ran out, until someone has been told. */
  finishedFor: string | null;
  /** The user's setting for alerts when the rest is over. */
  restAlerts: boolean;
};

type TimerActions = {
  start: (duration: number, sessionExerciseId?: string, notifBody?: string) => void;
  skip: () => void;
  addTime: (seconds: number) => void;
  sync: () => void; // recalculate remaining from wall-clock time
  reset: () => void;
  clearFinished: () => void;
  setRestAlerts: (enabled: boolean) => void;
};

const noRest: RestState = {
  isRunning: false,
  duration: 0,
  remaining: 0,
  endsAt: null,
  sessionExerciseId: null,
  notifBody: NOTIF_BODY,
};

const secondsUntil = (endsAt: number) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

export const useTimerStore = create<TimerState & TimerActions>()(
  persist(
    (set, get) => {
      const end = () => {
        if (get().restAlerts) cancelAlert();
        set({ ...noRest, finishedFor: null });
      };

      return {
        ...noRest,
        finishedFor: null,
        restAlerts: true,

        start: (duration, sessionExerciseId, notifBody) => {
          const endsAt = Date.now() + duration * 1000;
          const body = (notifBody ?? NOTIF_BODY).slice(0, MAX_NOTIF_BODY_LENGTH);
          if (get().restAlerts) scheduleAlert(endsAt, body);
          set({
            isRunning: true,
            duration,
            remaining: duration,
            endsAt,
            sessionExerciseId: sessionExerciseId ?? null,
            notifBody: body,
            finishedFor: null,
          });
        },

        skip: end,
        reset: end,

        addTime: (seconds) => {
          const { endsAt, duration, notifBody, restAlerts } = get();
          if (endsAt === null) return;
          const newEndsAt = endsAt + seconds * 1000;
          if (newEndsAt <= Date.now()) return end();
          if (restAlerts) scheduleAlert(newEndsAt, notifBody);
          const remaining = secondsUntil(newEndsAt);
          set({ endsAt: newEndsAt, remaining, duration: Math.max(duration, remaining) });
        },

        sync: () => {
          const { endsAt, remaining: shown, sessionExerciseId } = get();
          if (endsAt === null) return;
          const remaining = secondsUntil(endsAt);
          // The alert goes off by itself, so it isn't cancelled here.
          if (remaining === 0) set({ ...noRest, finishedFor: sessionExerciseId });
          else if (remaining !== shown) set({ remaining });
        },

        clearFinished: () => set({ finishedFor: null }),

        setRestAlerts: (enabled) => {
          const { restAlerts, endsAt, notifBody } = get();
          if (enabled === restAlerts) return;
          set({ restAlerts: enabled });
          if (endsAt === null) return;
          if (enabled) scheduleAlert(endsAt, notifBody);
          else cancelAlert();
        },
      };
    },
    {
      name: "rest-timer",
      partialize: ({ isRunning, duration, remaining, endsAt, sessionExerciseId, notifBody, restAlerts }) => ({
        isRunning, duration, remaining, endsAt, sessionExerciseId, notifBody, restAlerts,
      }),
      merge: (saved, current) => {
        const state = { ...current, ...(saved as Partial<TimerState>) };
        // A rest that ended while the app was closed is old news.
        return state.endsAt !== null && state.endsAt > Date.now()
          ? { ...state, remaining: secondsUntil(state.endsAt) }
          : { ...state, ...noRest };
      },
      onRehydrateStorage: () => (state) => {
        // The service worker forgets its timer when the browser stops it.
        if (state?.endsAt && state.restAlerts) scheduleAlert(state.endsAt, state.notifBody);
      },
    }
  )
);
