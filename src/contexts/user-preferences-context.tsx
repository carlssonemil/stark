"use client";

import { createContext, useContext } from "react";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";

interface UserPreferences {
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  defaultRestSeconds: number;
}

const UserPreferencesContext = createContext<UserPreferences>({
  distanceUnit: "km",
  weightUnit: "kg",
  defaultRestSeconds: 120,
});

export function UserPreferencesProvider({
  children,
  distanceUnit,
  weightUnit,
  defaultRestSeconds,
}: {
  children: React.ReactNode;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  defaultRestSeconds: number;
}) {
  return (
    <UserPreferencesContext.Provider value={{ distanceUnit, weightUnit, defaultRestSeconds }}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences(): UserPreferences {
  return useContext(UserPreferencesContext);
}
