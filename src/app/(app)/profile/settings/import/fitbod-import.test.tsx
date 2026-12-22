// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { prepare, run } = vi.hoisted(() => ({ prepare: vi.fn(), run: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("@/lib/db/client", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/fitbod-import", async (original) => ({
  ...(await original<object>()), prepareImport: prepare, importWorkouts: run,
}));

import type { FitbodFile } from "@/lib/fitbod-import";
import { FitbodImport } from "./fitbod-import";

const row = (day: string, name: string) => `2026-03-${day} 10:00:00 +0000,${name},8,80,0,0,0,0,false,,1`;
const FILE = ["Date,Exercise,Reps,Weight,Duration,Distance,Incline,Resistance,isWarmup", row("09", "Squat"), row("07", "Cable Crossover")].join("\n");
const KNOWN = [{ id: "squat", name: "Squat" }, { id: "fly", name: "Cable Crossover Fly High" }];

const choose = async (text: string) => {
  const input = screen.getByLabelText("Fitbod file");
  await act(async () => void fireEvent.change(input, { target: { files: [new File([text], "export.csv")] } }));
};
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const click = async (name: string) => {
  const element = await button(name);
  await act(async () => void fireEvent.click(element));
};
const heading = () => screen.getByRole("heading", { level: 1 }).textContent!.replaceAll("\u00a0", " ");

beforeEach(() => {
  vi.clearAllMocks();
  prepare.mockImplementation(async (file: FitbodFile) => ({
    known: KNOWN, workouts: file.workouts.toReversed().map((w, i) => ({ ...w, id: `w${i}` })),
  }));
});
afterEach(cleanup);

it("says so when it's the wrong file", async () => {
  render(<FitbodImport />);
  await choose("name,age\nAlex,30");
  expect((await screen.findByRole("alert")).textContent).toContain("isn't an export from Fitbod");
});

it("suggests the closest exercise for a name it doesn't know", async () => {
  run.mockResolvedValue(undefined);
  render(<FitbodImport />);
  await choose(FILE);
  await button("Import 2\u00a0workouts");
  expect(heading()).toBe("Check 1 exercise");
  expect((await button(/^Cable crossover fly high/)).getAttribute("aria-pressed")).toBe("true");
  await click("Import 2\u00a0workouts");
  expect(run.mock.calls[0][0]).toMatchObject({ from: 0, exerciseIds: { Squat: "squat", "Cable Crossover": "fly" } });
  expect(heading()).toBe("2 workouts are in");
});

it("waits until you've chosen when there's no close match", async () => {
  render(<FitbodImport />);
  await choose(FILE.replace("Cable Crossover", "Farmer Carry"));
  expect(((await button("Import 2\u00a0workouts")) as HTMLButtonElement).disabled).toBe(true);
});

it("says what was imported when it stops halfway, and continues from there", async () => {
  run.mockImplementationOnce(async ({ onSaved }) => {
    onSaved(1);
    throw new Error("down");
  });
  run.mockResolvedValueOnce(undefined);
  render(<FitbodImport />);
  await choose(FILE);
  await click("Import 2\u00a0workouts");
  expect(heading()).toBe("Stopped after 1 of 2");
  await click("Continue");
  expect(run.mock.calls[1][0].from).toBe(1);
  expect(heading()).toBe("2 workouts are in");
});

it("says when everything is already in Stark", async () => {
  prepare.mockResolvedValue({ known: KNOWN, workouts: [] });
  render(<FitbodImport />);
  await choose(FILE);
  await vi.waitFor(() => expect(heading()).toBe("Nothing new to import"));
});
