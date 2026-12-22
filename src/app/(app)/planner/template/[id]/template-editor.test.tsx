// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { router, templates } = vi.hoisted(() => ({
  router: { replace: vi.fn() },
  templates: { createTemplate: vi.fn(), updateTemplate: vi.fn(), deleteTemplate: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/workout/templates", () => templates);

import type { Template } from "@/lib/workout/templates";
import { TemplateEditor } from "./template-editor";

const template: Template = {
  id: "t1", name: "Push", shuffle: false,
  exercises: [
    { id: "a", exerciseId: "bench", name: "Bench Press", supersetGroup: null, sets: 4 },
    { id: "b", exerciseId: "fly", name: "Cable Fly", supersetGroup: 1, sets: 3 },
    { id: "c", exerciseId: "push", name: "Triceps Pushdown", supersetGroup: 1, sets: 3 },
  ],
};
const show = (t: Template | null = template) => render(<TemplateEditor template={t} />);
const tap = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const saved = () => templates.updateTemplate.mock.calls[0][1] as Template;
const leaves = () => vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/planner"));

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);

it("keeps a superset together when one of its exercises gets more rounds", async () => {
  show();
  await tap(/^Cable fly & triceps pushdown/);
  await tap("More rounds");
  await tap("Save template");
  expect(saved().exercises.map((e) => [e.id, e.supersetGroup, e.sets])).toEqual([["a", null, 4], ["b", 1, 4], ["c", 1, 4]]);
  await leaves();
});

it("moves a superset as one, and splits it when one is removed", async () => {
  show();
  await tap(/^Cable fly & triceps pushdown/);
  await tap("Move up");
  await tap("Remove cable fly");
  await tap("Save template");
  expect(saved().exercises.map((e) => [e.id, e.supersetGroup])).toEqual([["c", null], ["a", null]]);
});

it("needs a name and an exercise", () => {
  show(null);
  expect((screen.getByRole("button", { name: "Create template" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("No exercises yet")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Delete template" })).toBeNull();
});

it("asks before leaving an unsaved template", async () => {
  show();
  fireEvent.change(screen.getByLabelText("Template name"), { target: { value: "Push day" } });
  await act(async () => void fireEvent.click(screen.getByRole("link", { name: "Plan" })));
  expect(screen.getByRole("dialog").textContent).toContain("Leave without saving?");
  expect(router.replace).not.toHaveBeenCalled();
});

it("keeps what you changed when saving fails", async () => {
  templates.updateTemplate.mockRejectedValueOnce(new Error("down"));
  show();
  fireEvent.click(screen.getByRole("switch"));
  await tap("Save template");
  expect(screen.getByRole("alert").textContent).toContain("Couldn't save the template");
  expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
  expect(router.replace).not.toHaveBeenCalled();
});

it("says that deleting a template also clears it from the week", async () => {
  show();
  await tap("Delete template");
  const dialog = within(screen.getByRole("dialog"));
  expect(screen.getByRole("dialog").textContent).toContain("It also disappears from your week");
  await act(async () => void fireEvent.click(dialog.getByRole("button", { name: "Delete template" })));
  expect(templates.deleteTemplate).toHaveBeenCalledWith("t1");
  await leaves();
});
