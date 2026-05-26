"use client";

import { createContext, useContext } from "react";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";

interface UserPreferences {
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  defaultRestSeconds: number;
  progressionRepTarget: number;
}

const UserPreferencesContext = createContext<UserPreferences>({
  distanceUnit: "km",
  weightUnit: "kg",
  defaultRestSeconds: 60,
  progressionRepTarget: 8,
});

export function UserPreferencesProvider({
  children,
  distanceUnit,
  weightUnit,
  defaultRestSeconds,
  progressionRepTarget,
}: {
  children: React.ReactNode;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  defaultRestSeconds: number;
  progressionRepTarget: number;
}) {
  return (
    <UserPreferencesContext.Provider value={{ distanceUnit, weightUnit, defaultRestSeconds, progressionRepTarget }}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences(): UserPreferences {
  return useContext(UserPreferencesContext);
}
