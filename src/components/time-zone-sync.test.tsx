// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { TimeZoneSync } from "./time-zone-sync";

const current = Intl.DateTimeFormat().resolvedOptions().timeZone;

beforeEach(() => {
  refresh.mockReset();
  document.cookie = "tz=; max-age=0; path=/";
});
afterEach(cleanup);

it("saves the time zone and reloads the page once", () => {
  render(<TimeZoneSync saved="Mars/Olympus" />);
  expect(document.cookie).toContain(`tz=${current}`);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("does nothing when the time zone is already saved", () => {
  render(<TimeZoneSync saved={current} />);
  expect(refresh).not.toHaveBeenCalled();
});
