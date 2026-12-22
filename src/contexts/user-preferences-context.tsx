"use client";

import { createContext, useContext } from "react";
import { readPreferences, type Preferences } from "@/lib/preferences";

const UserPreferencesContext = createContext<Preferences>(readPreferences(null));

export function UserPreferencesProvider({ value, children }: { value: Preferences; children: React.ReactNode }) {
  return <UserPreferencesContext.Provider value={value}>{children}</UserPreferencesContext.Provider>;
}

export function useUserPreferences(): Preferences {
  return useContext(UserPreferencesContext);
}
