import { describe, it, expect } from "vitest";
import { fuzzyMatch, fuzzySearch } from "./fuzzy-search";

// ---------------------------------------------------------------------------
// fuzzyMatch
// ---------------------------------------------------------------------------
describe("fuzzyMatch", () => {
  it("matches an exact substring, case-insensitive", () => {
    expect(fuzzyMatch("bench", "Bench Press")).toBe(true);
  });

  it("matches out-of-order-free subsequences (typo/skip tolerant)", () => {
    expect(fuzzyMatch("bp", "Bench Press")).toBe(true);
    expect(fuzzyMatch("incdb", "Incline Dumbbell Press")).toBe(true);
  });

  it("does not match when characters are out of order", () => {
    expect(fuzzyMatch("pb", "Bench Press")).toBe(false);
  });

  it("does not match when a character is missing entirely", () => {
    expect(fuzzyMatch("benchz", "Bench Press")).toBe(false);
  });

  it("treats an empty query as matching everything", () => {
    expect(fuzzyMatch("", "Bench Press")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// fuzzySearch
// ---------------------------------------------------------------------------
describe("fuzzySearch", () => {
  const exercises = [
    { name: "Bench Press", muscle: "chest" },
    { name: "Incline Bench Press", muscle: "chest" },
    { name: "Barbell Row", muscle: "back" },
    { name: "Bicep Curl", muscle: "biceps" },
  ];

  it("returns all items unchanged when the query is blank", () => {
    expect(fuzzySearch(exercises, "", (e) => [e.name])).toEqual(exercises);
  });

  it("excludes items that don't match any field", () => {
    const result = fuzzySearch(exercises, "row", (e) => [e.name, e.muscle]);
    expect(result.map((r) => r.name)).toEqual(["Barbell Row"]);
  });

  it("ranks exact/prefix matches above subsequence matches", () => {
    const result = fuzzySearch(exercises, "bench", (e) => [e.name]);
    expect(result.map((r) => r.name)).toEqual(["Bench Press", "Incline Bench Press"]);
  });

  it("matches across a secondary field (e.g. muscle group)", () => {
    const result = fuzzySearch(exercises, "biceps", (e) => [e.name, e.muscle]);
    expect(result.map((r) => r.name)).toEqual(["Bicep Curl"]);
  });

  it("tolerates a skipped/typo'd character via subsequence matching", () => {
    const result = fuzzySearch(exercises, "bchpress", (e) => [e.name]);
    expect(result.map((r) => r.name)).toContain("Bench Press");
  });
});
