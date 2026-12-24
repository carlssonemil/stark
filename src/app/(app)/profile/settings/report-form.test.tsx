// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ReportForm } from "./report-form";

const answer = (status: number) => {
  const request = vi.fn<typeof fetch>(async () => Response.json({}, { status }));
  vi.stubGlobal("fetch", request);
  return request;
};
const button = () => screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement;
const field = () => screen.getByRole("textbox", { name: "What went wrong?" }) as HTMLTextAreaElement;
const write = (value: string) => fireEvent.change(field(), { target: { value } });
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([false, true])("only asks for a reply when they want one (%s)", async (wantsReply) => {
  const request = answer(200);
  const onSent = vi.fn();
  render(<ReportForm onSent={onSent} />);
  write("It broke");
  if (wantsReply) await click(screen.getByRole("switch", { name: /I'd like a reply/ }));
  await click(button());
  expect(JSON.parse(request.mock.calls[0][1]!.body as string)).toEqual({ text: "It broke", wantsReply });
  expect(onSent).toHaveBeenCalledTimes(1);
});

it("needs some text", () => {
  render(<ReportForm onSent={vi.fn()} />);
  expect(button().disabled).toBe(true);
  write("   ");
  expect(button().disabled).toBe(true);
});

it.each([
  [500, "Couldn't send that"],
  [429, "Try again tomorrow"],
])("keeps the text when it can't be sent (%i)", async (status, message) => {
  answer(status);
  const onSent = vi.fn();
  render(<ReportForm onSent={onSent} />);
  write("It broke");
  await click(button());
  expect(screen.getByRole("alert").textContent).toContain(message);
  expect(field().value).toBe("It broke");
  expect(onSent).not.toHaveBeenCalled();
});
