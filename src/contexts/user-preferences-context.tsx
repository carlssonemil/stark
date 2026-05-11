"use client";

import { createContext, useContext } from "react";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";

interface UserPreferences {
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
}

const UserPreferencesContext = createContext<UserPreferences>({
  distanceUnit: "km",
  weightUnit: "kg",
});

export function UserPreferencesProvider({
  children,
  distanceUnit,
  weightUnit,
}: {
  children: React.ReactNode;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
}) {
  return (
    <UserPreferencesContext.Provider value={{ distanceUnit, weightUnit }}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences(): UserPreferences {
  return useContext(UserPreferencesContext);
}
