import { expect, it } from "vitest";
import { readPreferences } from "./preferences";

const DEFAULTS = {
  weightUnit: "kg", distanceUnit: "km", defaultRestSeconds: 120, progressionRepTarget: 8, restAlerts: true,
};

it("falls back to the same defaults as the database", () => {
  expect(readPreferences({ preferences: {} })).toEqual(DEFAULTS);
  expect(readPreferences(null)).toEqual(DEFAULTS);
  expect(readPreferences({ preferences: { default_rest_seconds: "90", progression_rep_target: null } })).toEqual(DEFAULTS);
});

it("reads what the user chose", () => {
  expect(readPreferences({ preferences: { rest_alerts: false } }).restAlerts).toBe(false);
  expect(
    readPreferences({
      preferred_unit: "lbs",
      preferred_distance_unit: "mi",
      preferences: { default_rest_seconds: 75, progression_rep_target: 10 },
    }),
  ).toEqual({ weightUnit: "lbs", distanceUnit: "mi", defaultRestSeconds: 75, progressionRepTarget: 10, restAlerts: true });
});
