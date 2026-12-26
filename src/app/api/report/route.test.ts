import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { getCurrentUser } = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser }));

import { POST } from "./route";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const ISSUES = "https://api.github.com/repos/me/stark/issues";

let calls: { method: string; url: string; auth: string; body?: { title: string; body: string; labels: string[] } }[];
let recent: { body: string; created_at: string }[];
let githubIsDown: boolean;

const send = (body: unknown) =>
  POST(
    new Request("https://stark.emca.app/api/report", {
      method: "POST",
      headers: { "user-agent": "Test browser" },
      body: JSON.stringify(body),
    }),
  );
const created = () => calls.find(({ method, url }) => method === "POST" && url === ISSUES)?.body;

beforeEach(() => {
  calls = [];
  recent = [];
  githubIsDown = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("GITHUB_APP_ID", "123");
  vi.stubEnv("GITHUB_APP_PRIVATE_KEY", keys.privateKey);
  vi.stubEnv("GITHUB_REPO", "me/stark");
  getCurrentUser.mockResolvedValue({ id: "user-1", email: "alex@example.com", name: "Alex" });
  vi.stubGlobal("fetch", async (url: string, { method, headers, body }: RequestInit & { headers: Record<string, string> }) => {
    calls.push({ method: method!, url, auth: headers.authorization, body: body && JSON.parse(body as string) });
    if (githubIsDown) return new Response("", { status: 503 });
    if (url.endsWith("/installation")) return Response.json({ id: 7 });
    if (url.endsWith("/installations/7/access_tokens")) return Response.json({ token: "short-lived" });
    return Response.json(method === "GET" ? recent : { number: 1 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("creates an issue, without the name or email address", async () => {
  expect((await send({ text: "The timer stops\nwhen I lock my phone" })).status).toBe(200);
  const issue = created()!;
  expect(issue.title).toBe("The timer stops");
  expect(issue.labels).toEqual(["user report"]);
  expect(issue.body).toContain("```text\nThe timer stops\nwhen I lock my phone\n```");
  expect(issue.body).toContain("Test browser");
  expect(issue.body).toContain("`user-1`");
  expect(JSON.stringify(issue)).not.toMatch(/alex/i);
});

it("never includes the email address, even if an old version of the app asks for a reply", async () => {
  await send({ text: "Help", wantsReply: true });
  expect(JSON.stringify(created())).not.toMatch(/alex|reply/i);
});

it("logs in to GitHub as the app", async () => {
  await send({ text: "Help" });
  const [content, signature] = [calls[0].auth.slice(7, calls[0].auth.lastIndexOf(".")), calls[0].auth.split(".")[2]];
  expect(createVerify("RSA-SHA256").update(content).verify(keys.publicKey, signature, "base64url")).toBe(true);
  expect(JSON.parse(Buffer.from(content.split(".")[1], "base64url").toString()).iss).toBe("123");
  expect(calls.at(-1)!.auth).toBe("Bearer short-lived");
});

it("keeps what they write inside the code block", async () => {
  await send({ text: "Look:\n```\n@someone ![x](https://example.com/x.png)\n```\nend" });
  expect(created()!.body).toMatch(/^````text\nLook:\n```\n@someone .*\n```\nend\n````\n/);
});

it("breaks long lines, but keeps every word", async () => {
  const text = "word ".repeat(100).trim();
  await send({ text });
  const lines = created()!.body.split("```")[1].replace("text\n", "").trim().split("\n");
  expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(100);
  expect(lines.join(" ")).toBe(text);
});

it("stops someone who has sent five today", async () => {
  const issue = (userId: string, hoursAgo: number) => ({
    body: `**User number:** \`${userId}\``,
    created_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
  });
  recent = [...Array(4).fill(issue("user-1", 1)), issue("user-1", 30), ...Array(9).fill(issue("user-2", 1))];
  expect((await send({ text: "Help" })).status).toBe(200);
  recent.push(issue("user-1", 2));
  calls = [];
  expect((await send({ text: "Help" })).status).toBe(429);
  expect(created()).toBeUndefined();
});

it("refuses empty and very long reports", async () => {
  for (const body of [{}, { text: "  " }, { text: 5 }, { text: "x".repeat(2001) }, null])
    expect((await send(body)).status).toBe(400);
  expect(calls).toEqual([]);
});

it("needs a login", async () => {
  getCurrentUser.mockResolvedValue(null);
  expect((await send({ text: "Help" })).status).toBe(401);
  expect(calls).toEqual([]);
});

it("says so when GitHub can't be reached", async () => {
  githubIsDown = true;
  expect((await send({ text: "Help" })).status).toBe(500);
});
