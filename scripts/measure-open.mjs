// Times each part of opening Stark twice. Run it after the app has been idle
// for a day: a first time far above the second shows which part is slow to wake.
//
//   node --env-file=.env.local scripts/measure-open.mjs

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !anonKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set.");
  process.exit(1);
}

const TIMEOUT_MS = 9_000; // six requests, so under a minute in total

const requests = [
  // Without a code this route only redirects. Unlike /auth/login, which the
  // CDN caches, it always runs a server function.
  { name: "hosting", url: "https://stark.emca.app/auth/callback" },
  { name: "auth", url: `${supabaseUrl}/auth/v1/health`, headers: { apikey: anonKey } },
  {
    name: "query",
    url: `${supabaseUrl}/rest/v1/exercises?select=id&limit=1`,
    headers: { apikey: anonKey },
  },
];

async function time({ url, headers }) {
  const start = performance.now();
  let status;
  try {
    const response = await fetch(url, {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.arrayBuffer();
    status = response.status;
  } catch (error) {
    status = error.name;
  }
  return { ms: Math.round(performance.now() - start), status };
}

// One at a time, so that one request can't wake a service for the next
// row's first measurement any earlier than it would in the app.
console.log("name, first ms, second ms, status");
for (const request of requests) {
  const first = await time(request);
  const second = await time(request);
  console.log(`${request.name}, ${first.ms}, ${second.ms}, ${first.status}/${second.status}`);
}
