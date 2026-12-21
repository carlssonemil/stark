// Proves that one user can't reach another user's data through the Data API.
// Needs NEXT_PUBLIC_NEON_DATA_API_URL and a database token for each of two test
// accounts (from /api/auth/token) in TOKEN_A and TOKEN_B. A must have no profile
// yet, because the script creates one and deletes everything it made.
//
//   node --env-file=.env.local db/check-isolation.mjs

const url = process.env.NEXT_PUBLIC_NEON_DATA_API_URL;
const { TOKEN_A, TOKEN_B } = process.env;

if (!url || !TOKEN_A || !TOKEN_B) {
  console.error("NEXT_PUBLIC_NEON_DATA_API_URL, TOKEN_A and TOKEN_B must be set.");
  process.exit(1);
}

const userId = (token) =>
  JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;
const a = userId(TOKEN_A);
const b = userId(TOKEN_B);

if (a === b) {
  console.error("TOKEN_A and TOKEN_B belong to the same user.");
  process.exit(1);
}

async function request(token, method, path, body, headers = {}) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      prefer: "return=representation",
      ...headers,
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  return { status: response.status, ok: response.ok, data: text ? JSON.parse(text) : null };
}

const id = () => crypto.randomUUID();
const ids = {
  exercise: id(),
  template: id(),
  session: id(),
  sessionExercise: id(),
  set: id(),
};

// In the order the foreign keys need. `change` is a harmless update.
// `retry` is what B sends when trying to add a row to A's data: a new key, so
// that only the access rules, not a duplicate key, can refuse it.
const rows = [
  { table: "profiles", key: "id", row: { id: a, display_name: "Isolation check" }, change: { display_name: "Changed" } },
  { table: "exercises", key: "id", row: { id: ids.exercise, name: "Check", muscle_group: "chest", created_by: a }, change: { name: "Changed" } },
  { table: "body_weight_logs", key: "id", row: { id: id(), user_id: a, weight: 80 }, change: { weight: 1 } },
  { table: "workout_templates", key: "id", row: { id: ids.template, user_id: a, name: "Check" }, change: { name: "Changed" } },
  { table: "template_exercises", key: "id", row: { id: id(), template_id: ids.template, exercise_id: ids.exercise, order: 0 }, change: { notes: "Changed" } },
  { table: "weekly_schedule", key: "id", row: { id: id(), user_id: a, day_of_week: 0, template_id: ids.template }, change: { day_of_week: 1 }, retry: { day_of_week: 2 } },
  { table: "workout_sessions", key: "id", row: { id: ids.session, user_id: a, status: "completed" }, change: { notes: "Changed" } },
  { table: "session_exercises", key: "id", row: { id: ids.sessionExercise, session_id: ids.session, exercise_id: ids.exercise, order: 0 }, change: { order: 9 } },
  { table: "sets", key: "id", row: { id: ids.set, session_exercise_id: ids.sessionExercise, set_number: 1, weight: 50, reps: 5 }, change: { reps: 1 } },
  { table: "personal_records", key: "id", row: { id: id(), user_id: a, exercise_id: ids.exercise, record_type: "max_weight", value: 50, set_id: ids.set }, change: { value: 1 }, retry: { record_type: "max_reps" } },
  { table: "push_subscriptions", key: "id", row: { id: id(), user_id: a, endpoint: `https://example.com/${id()}`, p256dh: "x", auth: "x" }, change: { auth: "y" }, retry: { endpoint: `https://example.com/${id()}` } },
  { table: "push_notification_schedule", key: "user_id", row: { user_id: a, ends_at: new Date().toISOString() }, change: { cancelled: true } },
];

const RULE_VIOLATION = "42501";
let failed = false;

function report(name, problems) {
  if (problems.length) failed = true;
  console.log(`${problems.length ? "FAIL" : "ok  "}  ${name}${problems.length ? `: ${problems.join(", ")}` : ""}`);
}

const existing = await request(TOKEN_A, "GET", `profiles?id=eq.${a}&select=id`);
if (!existing.ok || existing.data.length) {
  console.error(existing.ok ? "User A already has a profile. Use a new test account." : `Can't read as A: ${existing.status}`);
  process.exit(1);
}

try {
  for (const { table, row } of rows) {
    const created = await request(TOKEN_A, "POST", table, row);
    if (!created.ok) throw new Error(`Couldn't create A's ${table} row: ${JSON.stringify(created.data)}`);
  }

  await Promise.all(
    rows.map(async ({ table, key, row, change, retry }) => {
      const problems = [];
      const path = `${table}?${key}=eq.${row[key]}`;

      const read = await request(TOKEN_B, "GET", path);
      if (!read.ok || read.data.length) problems.push(`B's read gave ${read.status}, ${read.data?.length} rows`);

      const updated = await request(TOKEN_B, "PATCH", path, change);
      if (!updated.ok || updated.data.length) problems.push(`B's update gave ${updated.status}`);

      const fresh = { ...row, ...(key === "id" && table !== "profiles" ? { id: id() } : {}), ...retry };
      const inserted = await request(TOKEN_B, "POST", table, fresh);
      if (inserted.data?.code !== RULE_VIOLATION) problems.push(`B's insert gave ${inserted.status} ${inserted.data?.code ?? ""}`);

      const deleted = await request(TOKEN_B, "DELETE", path);
      if (!deleted.ok || deleted.data.length) problems.push(`B's delete gave ${deleted.status}`);

      const after = await request(TOKEN_A, "GET", path);
      const unchanged = after.data?.length === 1 && Object.keys(change).every((field) => after.data[0][field] !== change[field]);
      if (!unchanged) problems.push("A's row changed or disappeared");

      report(table, problems);
    }),
  );

  const counts = await request(TOKEN_B, "POST", "rpc/get_exercise_session_counts", {});
  const leaked = !counts.ok || counts.data.some((row) => row.exercise_id === ids.exercise);
  report("get_exercise_session_counts", leaked ? ["B sees A's counts"] : []);

  const setPreference = (token, value) =>
    request(token, "POST", "rpc/set_profile_preference", { p_key: "check", p_value: value });
  const ownPreference = await setPreference(TOKEN_A, 1);
  const otherPreference = await setPreference(TOKEN_B, 2);
  const profile = await request(TOKEN_A, "GET", `profiles?id=eq.${a}&select=preferences`);
  const saved = profile.data?.[0]?.preferences.check;
  report("set_profile_preference", [
    ...(ownPreference.ok ? [] : [`A can't save a preference: ${ownPreference.data?.message}`]),
    ...(otherPreference.ok ? [] : [`B can't call it: ${otherPreference.data?.message}`]),
    ...(saved === 1 ? [] : [`A's preference is ${saved}, not 1`]),
  ]);

  // Not exposed by the Data API at all, whichever schema is asked for.
  const tables = ["user", "session", "account", "jwks"];
  const auth = await Promise.all(
    tables.map((table) => request(TOKEN_B, "GET", table, undefined, { "accept-profile": "better_auth" })),
  );
  report("better_auth", auth.flatMap((r, i) => (r.ok ? [`${tables[i]} is readable`] : [])));
} finally {
  // Newest first. A's profile can't be deleted through the API by design.
  for (const { table, key, row } of rows.toReversed()) {
    if (table !== "profiles") await request(TOKEN_A, "DELETE", `${table}?${key}=eq.${row[key]}`);
  }
}

console.log("A's empty profile is left behind: users can't delete their own profile row.");
process.exit(failed ? 1 : 0);
