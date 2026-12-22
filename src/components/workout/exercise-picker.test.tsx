// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));

import { ExercisePicker } from "./exercise-picker";

const exercise = (id: string, name: string, muscle_group = "chest") => ({
  id, name, muscle_group, equipment: "barbell", tracking_type: "weight_reps",
});
const EXERCISES = [
  exercise("bench", "Bench Press"), exercise("fly", "Cable Fly"), exercise("squat", "Squat", "legs"),
];

const onPick = vi.fn();
const onOpenChange = vi.fn();
let down = false;

beforeEach(() => {
  vi.resetAllMocks();
  down = false;
  onPick.mockResolvedValue(undefined);
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const table = new URL(url).pathname.split("/").pop();
    if (down) return Response.json({ message: "down" }, { status: 500 });
    if (init.method === "POST" && table === "exercises")
      return Response.json({ id: "new", ...JSON.parse(init.body as string) }, { status: 201 });
    return Response.json(table === "exercises" ? EXERCISES : [{ exercise_id: "squat", session_count: 3 }]);
  });
});
afterEach(cleanup);

const open = (props: Partial<Parameters<typeof ExercisePicker>[0]> = {}) =>
  render(<ExercisePicker open onOpenChange={onOpenChange} inWorkout={[]} onPick={onPick} {...props} />);
const row = (name: RegExp) => screen.findByRole("button", { name });
const search = (text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Search exercises" }), { target: { value: text } });

it("counts the selection on the button", async () => {
  open();
  fireEvent.click(await row(/^Bench press/));
  expect(screen.getByRole("button", { name: "Add 1 exercise" })).toBeTruthy();
  fireEvent.click(await row(/^Squat/));
  expect(screen.getByRole("button", { name: "Add 2 exercises" })).toBeTruthy();
  fireEvent.click(await row(/^Squat/));
  fireEvent.click(await row(/^Bench press/));
  expect(screen.queryByRole("button", { name: /^Add / })).toBeNull();
});

it("adds in the order they were tapped", async () => {
  open();
  fireEvent.click(await row(/^Squat/));
  fireEvent.click(await row(/^Bench press/));
  fireEvent.click(screen.getByRole("button", { name: "Add 2 exercises" }));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(onPick.mock.calls[0][0].map((e: { id: string }) => e.id)).toEqual(["squat", "bench"]);
});

it("keeps the selection when the search changes", async () => {
  open();
  fireEvent.click(await row(/^Bench press/));
  search("squat");
  expect(screen.queryByRole("button", { name: /^Bench press/ })).toBeNull();
  expect(screen.getByRole("button", { name: "Add 1 exercise" })).toBeTruthy();
});

it("swaps with one tap", async () => {
  open({ swapping: { id: "bench", name: "Bench Press", muscleGroup: "chest" } });
  expect(screen.getByRole("heading", { name: "Swap bench press" })).toBeTruthy();
  fireEvent.click(await row(/^Cable fly/));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(onPick.mock.calls[0][0]).toEqual([expect.objectContaining({ id: "fly" })]);
  expect(screen.queryByRole("button", { name: /^Bench press/ })).toBeNull();
});

it("offers to create what you searched for", async () => {
  open();
  await row(/^Squat/);
  search("Zercher squat");
  fireEvent.click(await row(/^Create exercise/));
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Zercher squat");
});

it("comes back with the new exercise selected", async () => {
  open();
  fireEvent.click(await row(/^Bench press/));
  search("Zercher squat");
  fireEvent.click(await row(/^Create exercise/));
  const create = screen.getByRole<HTMLButtonElement>("button", { name: "Create exercise" });
  expect(create.disabled).toBe(true);
  fireEvent.click(within(screen.getByRole("group", { name: "What it trains" })).getByRole("button", { name: "Legs" }));
  fireEvent.click(within(screen.getByRole("group", { name: "Equipment" })).getByRole("button", { name: "Smith machine" }));
  fireEvent.click(create);
  expect(await screen.findByRole("button", { name: "Add 2 exercises" })).toBeTruthy();
  const [, init] = fetchMock.mock.calls.find(([, i]) => i.method === "POST" && i.body?.includes("Zercher"))!;
  expect(JSON.parse(init.body)).toEqual({
    name: "Zercher squat", muscle_group: "legs", equipment: "smith_machine",
    tracking_type: "weight_reps", is_default: false, created_by: "u1",
  });
  expect((await row(/^Zercher squat/)).getAttribute("aria-pressed")).toBe("true");
});

it("marks exercises already in the workout", async () => {
  open({ inWorkout: ["squat"] });
  expect((await row(/^Squat/)).textContent).toContain("in this workout");
  expect((await row(/^Bench press/)).textContent).not.toContain("in this workout");
});

it("keeps the selection and says so when adding fails", async () => {
  onPick.mockRejectedValue(new Error("offline"));
  open();
  fireEvent.click(await row(/^Bench press/));
  fireEvent.click(screen.getByRole("button", { name: "Add 1 exercise" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Add 1 exercise" }).disabled).toBe(false);
  expect(onOpenChange).not.toHaveBeenCalled();
});

it("can try again when the exercises can't be loaded", async () => {
  down = true;
  open();
  const retry = await screen.findByRole("button", { name: "Try again" });
  down = false;
  fireEvent.click(retry);
  expect(await row(/^Bench press/)).toBeTruthy();
});
