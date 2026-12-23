import { expect, it } from "vitest";

import { wrapLines } from "./share-achievement";

it("breaks long names into lines that fit", () => {
  const fits = (line: string) => line.length <= 12;
  expect(wrapLines("workouts", fits)).toEqual(["workouts"]);
  expect(wrapLines("kg machine shoulder press", fits)).toEqual(["kg machine", "shoulder", "press"]);
  // A word that's too long still gets its own line
  expect(wrapLines("kg extraordinarily long", fits)).toEqual(["kg", "extraordinarily", "long"]);
});
