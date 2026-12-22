import { create } from "zustand";

/** The month or day you last looked at in History, which a workout leads back to. */
export const useHistoryStore = create<{ href: string | null }>()(() => ({ href: null }));
