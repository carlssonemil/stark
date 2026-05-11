import { create } from "zustand";
import { persist } from "zustand/middleware";

type TimerState = {
  isRunning: boolean;
  duration: number;
  remaining: number;
  endsAt: number | null; // epoch ms when the timer will finish
  sessionExerciseId: string | null;
};

type TimerActions = {
  start: (duration: number, sessionExerciseId?: string) => void;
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
};

export const useTimerStore = create<TimerState & TimerActions>()(
  persist(
    (set, get) => ({
  ...initialState,

  start: (duration, sessionExerciseId) =>
    set({
      isRunning: true,
      duration,
      remaining: duration,
      endsAt: Date.now() + duration * 1000,
      sessionExerciseId: sessionExerciseId ?? null,
    }),

  pause: () =>
    set((state) => ({
      isRunning: false,
      endsAt: null,
      remaining: state.remaining,
    })),

  resume: () =>
    set((state) => ({
      isRunning: true,
      endsAt: Date.now() + state.remaining * 1000,
    })),

  skip: () => set({ isRunning: false, remaining: 0, endsAt: null }),

  reset: () => set(initialState),

  addTime: (seconds) =>
    set((state) => {
      const newRemaining = Math.max(0, state.remaining + seconds);
      return {
        remaining: newRemaining,
        duration: Math.max(state.duration, newRemaining),
        endsAt: state.isRunning ? Date.now() + newRemaining * 1000 : state.endsAt,
      };
    }),

  sync: () => {
    const { isRunning, endsAt } = get();
    if (!isRunning || endsAt === null) return;
    const remaining = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
    set({ remaining, isRunning: remaining > 0 });
  },
    }),
    { name: "rest-timer" }
  )
);

