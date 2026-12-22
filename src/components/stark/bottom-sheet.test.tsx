// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { BottomSheet } from "./bottom-sheet";

afterEach(cleanup);

function Page() {
  const [sheet, setSheet] = useState<"first" | "second" | null>(null);
  const close = () => setSheet(null);
  return (
    <>
      <button onClick={() => setSheet("first")}>Open</button>
      <BottomSheet open={sheet === "first"} onOpenChange={close} title="First">
        <button onClick={() => setSheet("second")}>Go on</button>
      </BottomSheet>
      <BottomSheet open={sheet === "second"} onOpenChange={close} title="Second">
        <p>Content</p>
      </BottomSheet>
    </>
  );
}

const press = (name: string) => {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
};

it("returns to the button that opened it", async () => {
  render(<Page />);
  press("Open");
  await screen.findByRole("dialog", { name: "First" });
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open" })));
});

it("returns to the page's button after one sheet led to another", async () => {
  render(<Page />);
  press("Open");
  await screen.findByRole("dialog", { name: "First" });
  press("Go on");
  const second = await screen.findByRole("dialog", { name: "Second" });
  await waitFor(() => expect(document.activeElement).toBe(second));
  fireEvent.keyDown(second, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open" })));
});
