import { create } from "zustand";
import type { Period } from "@/lib/workout/progress";

type ProgressState = {
  period: Period;
  setPeriod: (period: Period) => void;
  /** The last list you opened, which exercise pages lead back to. */
  list: { href: string; label: string };
};

/** One period for Progress and every exercise page, until the app is closed. */
export const useProgressStore = create<ProgressState>()((set) => ({
  period: "12w",
  setPeriod: (period) => set({ period }),
  list: { href: "/stats", label: "Progress" },
}));
