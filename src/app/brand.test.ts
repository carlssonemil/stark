import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import manifest from "./manifest";

const serviceWorker = readFileSync("public/sw.js", "utf8");

it("only points notifications at icons that exist", () => {
  const icons = [...serviceWorker.matchAll(/"(\/[^"]+\.png)"/g)].map((m) => m[1]);
  expect(icons.length).toBeGreaterThan(0);
  for (const icon of icons) expect(existsSync(`public${icon}`), icon).toBe(true);
});

it("replaces icons cached by the old version", () => {
  expect(serviceWorker).toContain('const CACHE = "stark-v2"');
});

it("uses the new colour and a dark start", () => {
  expect(manifest()).toMatchObject({ theme_color: "#0C0C0C", background_color: "#0C0C0C" });
});
