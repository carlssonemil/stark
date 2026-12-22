import { expect, it } from "vitest";
import { orderExercises, type PickedExercise } from "./exercise-order";

const make = (name: string, muscle_group: string): PickedExercise => ({
  id: name, name, muscle_group, equipment: "barbell", tracking_type: "weight_reps",
});
const all = [make("Barbell Curl", "biceps"), make("Bench Press", "chest"), make("Cable Fly", "chest"), make("Squat", "legs")];
const counts = { Squat: 38, "Bench Press": 41, "Barbell Curl": 12 };
const names = (list: PickedExercise[]) => list.map((e) => e.name);

it("puts your most used first", () => {
  expect(names(orderExercises(all, counts, {}))).toEqual(["Bench Press", "Squat", "Barbell Curl", "Cable Fly"]);
});

it("puts the same muscle first when swapping", () => {
  expect(names(orderExercises(all, counts, { muscle: "chest" }))).toEqual([
    "Bench Press", "Cable Fly", "Squat", "Barbell Curl",
  ]);
});

it("orders by match when searching, not by use", () => {
  expect(names(orderExercises(all, counts, { query: "cab" }))[0]).toBe("Cable Fly");
  expect(names(orderExercises(all, counts, { query: "zercher" }))).toEqual([]);
});

it("uses how often you do them when matches are equally good", () => {
  expect(names(orderExercises(all, counts, { query: "chest" })).slice(0, 2)).toEqual(["Bench Press", "Cable Fly"]);
});
