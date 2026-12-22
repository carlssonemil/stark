import { describe, expect, it } from "vitest";
import { formatSetDuration } from "./next-set";

describe("formatSetDuration", () => {
  it("formats sub-minute durations as seconds", () => {
    expect(formatSetDuration(45)).toBe("45s");
  });

  it("formats whole minutes without seconds", () => {
    expect(formatSetDuration(120)).toBe("2m");
  });

  it("formats mixed minutes and seconds", () => {
    expect(formatSetDuration(95)).toBe("1:35");
  });
});
