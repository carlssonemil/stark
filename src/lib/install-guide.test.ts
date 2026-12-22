import { expect, it } from "vitest";
import { installGuide } from "./install-guide";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";
const agents = {
  "Safari on iOS 26": `${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`,
  "Safari on iOS 18": `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`,
  CriOS: `${IPHONE} CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1`,
  FxiOS: `${IPHONE} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`,
  EdgiOS: `${IPHONE} Version/18.0 EdgiOS/143.0.3650.75 Mobile/15E148 Safari/604.1`,
  "Instagram's browser on iPhone": `${IPHONE} Mobile/22H20 Instagram 400.0.0.29.79 (iPhone16,2; iOS 18_7; en_US; en; scale=3.00; 1179x2556)`,
  "DuckDuckGo on iPhone": `${IPHONE} Version/18.6 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15`,
  "Chrome on Android": `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`,
  "Firefox on Android": "Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0",
  SamsungBrowser: `${ANDROID} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`,
  EdgA: `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0`,
  "Instagram's browser on Android": "Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 400.0.0",
  "Chrome on a Mac": `${MAC} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36`,
  "Safari on a Mac": `${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15`,
} as const;
const guide = (agent: keyof typeof agents, more: object = {}) =>
  installGuide({ userAgent: agents[agent], maxTouchPoints: agent.includes("Mac") ? 0 : 5, standalone: false, canPrompt: false, ...more });

it.each([
  ["Safari on iOS 26", "ios-safari"],
  ["Safari on iOS 18", "ios-safari-old"],
  ["CriOS", "ios-chrome"],
  ["FxiOS", "ios-firefox"],
  ["EdgiOS", "ios-edge"],
  ["Instagram's browser on iPhone", "generic"],
  ["DuckDuckGo on iPhone", "generic"],
  ["Chrome on Android", "android-chrome"],
  ["Firefox on Android", "android-firefox"],
  ["SamsungBrowser", "android-samsung"],
  ["EdgA", "android-edge"],
  ["Instagram's browser on Android", "generic"],
  ["Chrome on a Mac", "skip"],
  ["Safari on a Mac", "skip"],
] as const)("%s → %s", (agent, expected) => {
  expect(guide(agent)).toBe(expected);
});

it("recognises an iPad that says it's a Mac", () => {
  expect(guide("Safari on a Mac", { maxTouchPoints: 5 })).toBe("ios-safari");
});

it("offers Install when an Android browser allows it, but not on a computer", () => {
  expect(guide("Chrome on Android", { canPrompt: true })).toBe("prompt");
  expect(guide("SamsungBrowser", { canPrompt: true })).toBe("prompt");
  expect(guide("Chrome on a Mac", { canPrompt: true })).toBe("skip");
});

it("skips the guide when already installed", () => {
  for (const agent of Object.keys(agents) as (keyof typeof agents)[])
    expect(guide(agent, { standalone: true, canPrompt: true })).toBe("skip");
});
