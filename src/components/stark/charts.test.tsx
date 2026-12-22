// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TrendChart } from "./trend-chart";
import { WeekChart } from "./week-chart";

const points = [
  { day: "2026-12-01", value: 100 }, { day: "2026-12-11", value: 95 }, { day: "2026-12-21", value: 104.5 },
];
const format = (n: number) => `${n} kg`;
const chart = (props = {}) =>
  render(<TrendChart points={points} format={format} height={140} label="Bench press" today="2026-12-22" {...props} />);

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, width: 200, top: 0, height: 140 } as DOMRect);
});
afterEach(cleanup);

it("shows values on hover, and hides them when the mouse leaves", () => {
  chart();
  const image = screen.getByRole("img");
  fireEvent.pointerMove(image, { clientX: 95, pointerType: "mouse" });
  expect(screen.getByText("95 kg")).toBeTruthy();
  fireEvent.pointerLeave(image, { pointerType: "mouse" });
  expect(screen.queryByText("95 kg")).toBeNull();
});

it("draws one point without failing", () => {
  const { container } = chart({ points: points.slice(0, 1) });
  expect(container.innerHTML).not.toContain("NaN");
  cleanup();
  expect(chart({ points: [] }).container.innerHTML).toBe("");
});

it("draws a flat line when nothing changed", () => {
  const { container } = chart({ points: points.map((p) => ({ ...p, value: 100 })) });
  expect(container.querySelector("path")!.getAttribute("d")).toBe("M0.00 50.00L50.00 50.00L100.00 50.00");
});

it("describes the chart in words for screen readers", () => {
  chart();
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
    "Bench press: from 100 kg on 1\u00a0December to 104.5 kg yesterday, highest 104.5 kg.",
  );
});

it("lets you move along the chart with arrow keys", () => {
  chart({ scrub: true });
  const slider = screen.getByRole("slider", { name: /^Bench press/ });
  expect(slider.getAttribute("aria-valuetext")).toBe("104.5 kg, yesterday");
  fireEvent.keyDown(slider, { key: "ArrowLeft" });
  expect(slider.getAttribute("aria-valuetext")).toBe("95 kg, 11\u00a0December");
  fireEvent.keyDown(slider, { key: "Home" });
  fireEvent.keyDown(slider, { key: "ArrowLeft" });
  expect(slider.getAttribute("aria-valuetext")).toBe("100 kg, 1\u00a0December");
  fireEvent.keyDown(slider, { key: "End" });
  expect(slider.getAttribute("aria-valuetext")).toBe("104.5 kg, yesterday");
});

it("lets you drag along the chart with a finger", () => {
  chart({ scrub: true });
  fireEvent.pointerDown(screen.getByRole("slider"), { clientX: 10, pointerType: "touch" });
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("100 kg, 1\u00a0December");
});

it("names months when that's what the bars are", () => {
  const months = ["2025-12-01", "2026-01-01"].map((start) => ({ start, workouts: 9, lifted: 0, minutes: 0, rating: null }));
  render(<WeekChart by="month" totals={months} measure="workouts" format={String} selected={null} onSelect={vi.fn()} />);
  expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["December\u00a02025: 9", "January: 9"]);
  expect(screen.getByText("This month")).toBeTruthy();
});

it("selects a week, and lets go of it when tapped again", () => {
  const weeks = [
    { start: "2026-12-14", workouts: 3, lifted: 0, minutes: 0, rating: null },
    { start: "2026-12-21", workouts: 0, lifted: 0, minutes: 0, rating: null },
  ];
  const onSelect = vi.fn();
  const show = (selected: number | null) => (
    <WeekChart by="week" totals={weeks} measure="workouts" format={(n) => `${n ?? "none"}`} selected={selected} onSelect={onSelect} />
  );
  const { rerender } = render(show(null));
  const [first, last] = screen.getAllByRole("button");
  expect(first.getAttribute("aria-label")).toBe("Week of 14\u00a0December: 3");
  fireEvent.click(first);
  expect(onSelect).toHaveBeenLastCalledWith(0);
  rerender(show(0));
  fireEvent.click(first);
  expect(onSelect).toHaveBeenLastCalledWith(null);
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(onSelect).toHaveBeenLastCalledWith(1);
  expect(document.activeElement).toBe(last);
});
