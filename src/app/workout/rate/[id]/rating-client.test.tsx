// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { replace, toastError, fetchMock } = vi.hoisted(() => ({
  replace: vi.fn(),
  toastError: vi.fn(),
  fetchMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));
// The real client, because the bug was a query that was built but never sent.
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({
      dataApiUrl: "https://db.example",
      options: { global: { fetch: fetchMock } },
    }),
}));

import { RatingClient } from "./rating-client";

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);

const open = (props: Partial<Parameters<typeof RatingClient>[0]> = {}) =>
  render(<RatingClient sessionId="s1" next="/workout/summary/s1" rating={null} note={null} segments={[]} {...props} />);

describe("RatingClient", () => {
  it("saves the rating and note before moving on", async () => {
    open();
    expect(screen.queryByPlaceholderText("Add a note")).toBeNull();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    fireEvent.click(screen.getByRole("radio", { name: "Amazing" }));
    expect(screen.getByRole("heading", { name: "Amazing" })).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("Add a note"), { target: { value: " Strong " } });
    fireEvent.click(screen.getByText("Continue"));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/workout/summary/s1"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/workout_sessions?id=eq.s1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ rating: 5, rating_comment: "Strong" });
  });

  it("stays on the page and says so when saving fails", async () => {
    open();
    fetchMock.mockResolvedValue(Response.json({ message: "no" }, { status: 500 }));
    fireEvent.click(screen.getByRole("radio", { name: "Good" }));
    fireEvent.click(screen.getByText("Continue"));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByText<HTMLButtonElement>("Continue").disabled).toBe(false);
  });

  it("skips without saving", async () => {
    open();
    fireEvent.click(screen.getByText("Skip"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/workout/summary/s1"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("carries ?changed=1 from rating to summary", () => {
    open({ next: "/workout/summary/s1?changed=1" });
    fireEvent.click(screen.getByText("Skip"));
    expect(replace).toHaveBeenCalledWith("/workout/summary/s1?changed=1");
  });

  it("starts from the saved rating when you change it", () => {
    open({ rating: 2, note: "Tired" });
    expect(screen.getByRole("heading", { name: "Bad" })).toBeTruthy();
    expect(screen.getByDisplayValue("Tired")).toBeTruthy();
    expect(screen.getByText("Save changes")).toBeTruthy();
  });
});
