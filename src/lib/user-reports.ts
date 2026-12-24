import { createSign } from "node:crypto";

export const MAX_REPORT_LENGTH = 2000;
const MAX_PER_DAY = 5;
const LABEL = "user report";
const DAY_MS = 24 * 60 * 60 * 1000;

export type UserReport = { userId: string; text: string; browser: string; replyTo?: string };

/** Saves what a user wrote as an issue in Stark's repo. Resolves to false when they've sent enough for today. */
export async function sendUserReport(report: UserReport): Promise<boolean> {
  const github = await connect();
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const recent: { body: string | null; created_at: string }[] = await github(
    "GET",
    `/issues?${new URLSearchParams({ labels: LABEL, state: "all", since, per_page: "100" })}`,
  );
  // `since` also finds older issues that someone changed today.
  const theirs = recent.filter((issue) => issue.created_at >= since && issue.body?.includes(report.userId));
  if (theirs.length >= MAX_PER_DAY) return false;
  await github("POST", "/issues", { ...toIssue(report), labels: [LABEL] });
  return true;
}

export function toIssue({ userId, text, browser, replyTo }: UserReport) {
  const firstLine = text.trim().split("\n")[0];
  return {
    title: firstLine.length > 70 ? `${firstLine.slice(0, 69).trimEnd()}…` : firstLine,
    body: [
      asPlainText(wrap(text.trim())),
      `**Reply to:** ${replyTo ? `\`${replyTo}\`` : "no reply wanted"}`,
      // The same number as in Sentry, to find what went wrong for them
      `**User number:** \`${userId}\``,
      "**Browser:**",
      asPlainText(browser.slice(0, 300)),
    ].join("\n\n"),
  };
}

// In a code block, nothing a user writes can notify people, load pictures or
// link to other issues. The fence is longer than any in the text.
function asPlainText(text: string) {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

// Code blocks don't break long lines themselves.
const wrap = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(/(.{1,100})( +|$)/g, "$1\n").trimEnd())
    .join("\n");

/** Logs in as Stark's own GitHub app, which can only reach the issues in this repo. */
async function connect() {
  const { GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, GITHUB_REPO } = process.env;
  if (!GITHUB_APP_ID || !GITHUB_APP_PRIVATE_KEY || !GITHUB_REPO) throw new Error("The GitHub app isn't set up");
  const app = appToken(GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY);
  const { id } = await request(app, "GET", `/repos/${GITHUB_REPO}/installation`);
  const { token } = await request(app, "POST", `/app/installations/${id}/access_tokens`);
  return (method: string, path: string, body?: object) => request(token, method, `/repos/${GITHUB_REPO}${path}`, body);
}

function appToken(appId: string, privateKey: string) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  // A minute back, in case GitHub's clock is behind
  const content = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({ iss: appId, iat: now - 60, exp: now + 300 })}`;
  return `${content}.${createSign("RSA-SHA256").update(content).sign(privateKey, "base64url")}`;
}

async function request(token: string, method: string, path: string, body?: object) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "user-agent": "stark",
      "x-github-api-version": "2022-11-28",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${method} ${path.split("?")[0]}`);
  return response.json();
}
