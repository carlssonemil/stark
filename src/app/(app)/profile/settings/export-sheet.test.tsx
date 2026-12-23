// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { loadExport, saveFile } = vi.hoisted(() => ({ loadExport: vi.fn(), saveFile: vi.fn() }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me", email: "me@example.com" }) }));
vi.mock("@/lib/db/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/save-file", () => ({ saveFile }));
vi.mock("@/lib/export-data", async (original) => ({ ...(await original<object>()), loadExport }));

import { ExportFiles } from "./export-sheet";

const data = { profile: { preferred_unit: "kg", preferred_distance_unit: "km" }, workouts: [] };
const show = () => act(async () => void render(<ExportFiles />));
const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  vi.resetAllMocks();
  loadExport.mockResolvedValue(data);
});
afterEach(cleanup);

it("saves either file", async () => {
  await show();
  await click("Save spreadsheet");
  await click("Save full copy");
  expect(saveFile.mock.calls.map(([file]) => file.name)).toEqual([
    expect.stringMatching(/^stark-\d{4}-\d\d-\d\d\.csv$/),
    expect.stringMatching(/^stark-\d{4}-\d\d-\d\d\.json$/),
  ]);
});

it("can try again after a failure", async () => {
  loadExport.mockRejectedValueOnce(new Error("down"));
  await show();
  expect(screen.getByRole("alert").textContent).toContain("Couldn't get your data");
  await click("Try again");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("button", { name: "Save spreadsheet" })).toBeTruthy();
});
