// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmSheet } from "./confirm-sheet";
import { NumberStepper } from "./number-stepper";
import { RatingBars } from "./rating-bars";

afterEach(cleanup);

describe("NumberStepper", () => {
  const setup = (value: number | null, props = {}) => {
    const onChange = vi.fn();
    render(
      <NumberStepper value={value} step={2.5} min={0} label="weight" unit="kg" onChange={onChange} {...props} />,
    );
    return { onChange, input: screen.getByRole<HTMLInputElement>("textbox", { name: "weight" }) };
  };

  it("accepts a comma as decimal sign", () => {
    const { onChange, input } = setup(80);
    fireEvent.change(input, { target: { value: "82,5" } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenLastCalledWith(82.5);
  });

  it("shortens the long decimals of imported weights, without changing them", () => {
    const { onChange, input } = setup(20.411656);
    expect(input.value).toBe("20.41");
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("never steps below the minimum", () => {
    const { onChange } = setup(1);
    fireEvent.click(screen.getByRole("button", { name: "Less weight" }));
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it("raises a typed number to the minimum", () => {
    const { onChange, input } = setup(8, { min: 1, step: 1 });
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it("keeps the old value when the field is left empty", () => {
    const { onChange, input } = setup(80);
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe("80");
  });

  // Safari on iPhone doesn't blur a field when you tap a button.
  it("steps from the number being typed", () => {
    const { onChange, input } = setup(80);
    fireEvent.change(input, { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "More weight" }));
    expect(onChange).toHaveBeenLastCalledWith(102.5);
  });

  it("reports a number before the field is left", () => {
    const { onChange, input } = setup(80);
    fireEvent.change(input, { target: { value: "100" } });
    expect(onChange).toHaveBeenLastCalledWith(100);
  });

  it("starts from the minimum when there is no value yet", () => {
    const { onChange } = setup(null);
    fireEvent.click(screen.getByRole("button", { name: "More weight" }));
    expect(onChange).toHaveBeenCalledWith(2.5);
  });
});

describe("RatingBars", () => {
  it("names small rating bars for screen readers", () => {
    render(<RatingBars value={4} size="small" />);
    expect(screen.getByRole("img", { name: "Felt good" })).toBeTruthy();
  });

  it("shows nothing for a workout without a rating", () => {
    const { container } = render(<RatingBars value={null} size="small" />);
    expect(container.innerHTML).toBe("");
  });

  it("lets you pick a rating", () => {
    const onChange = vi.fn();
    render(<RatingBars value={null} size="large" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "Amazing" }));
    expect(onChange).toHaveBeenCalledWith(5);
  });
});

describe("ConfirmSheet", () => {
  const setup = (onConfirm: () => Promise<void>) => {
    const onOpenChange = vi.fn();
    render(
      <ConfirmSheet
        open
        onOpenChange={onOpenChange}
        title="Delete workout?"
        description="You can't undo this."
        keepLabel="Keep workout"
        deleteLabel="Delete workout"
        onConfirm={onConfirm}
      />,
    );
    return { onOpenChange, del: screen.getByRole<HTMLButtonElement>("button", { name: "Delete workout" }) };
  };

  it("keeps the confirm sheet open when deleting fails", async () => {
    const { onOpenChange, del } = setup(() => Promise.reject(new Error("offline")));
    fireEvent.click(del);
    expect(del.disabled).toBe(true);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(del.disabled).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes once it's deleted", async () => {
    const { onOpenChange, del } = setup(() => Promise.resolve());
    fireEvent.click(del);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
