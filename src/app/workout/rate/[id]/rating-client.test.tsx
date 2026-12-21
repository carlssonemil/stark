// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push, toastError, fetchMock } = vi.hoisted(() => ({
  push: vi.fn(),
  toastError: vi.fn(),
  fetchMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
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
  render(<RatingClient sessionId="s1" />);
});
afterEach(cleanup);

describe("RatingClient", () => {
  it("saves the rating and note before moving on", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    fireEvent.click(screen.getByText("Amazing"));
    fireEvent.change(screen.getByPlaceholderText(/Add a note/), { target: { value: " Strong " } });
    fireEvent.click(screen.getByText("Save & continue"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/workout/summary/s1"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/workout_sessions?id=eq.s1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ rating: 5, rating_comment: "Strong" });
  });

  it("stays on the page and says so when saving fails", async () => {
    fetchMock.mockResolvedValue(Response.json({ message: "no" }, { status: 500 }));
    fireEvent.click(screen.getByText("Good"));
    fireEvent.click(screen.getByText("Save & continue"));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText<HTMLButtonElement>("Save & continue").disabled).toBe(false);
  });

  it("skips without saving", async () => {
    fireEvent.click(screen.getByText("Skip"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/workout/summary/s1"));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
