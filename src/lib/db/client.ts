import { NeonPostgrestClient, fetchWithToken } from "@neon/postgrest-js";
import { getBrowserToken } from "@/lib/auth/browser-session";
import { reportRefusals } from "@/lib/monitoring/browser";

export function createClient() {
  return new NeonPostgrestClient({
    dataApiUrl: process.env.NEXT_PUBLIC_NEON_DATA_API_URL!,
    options: { global: { fetch: reportRefusals(fetchWithToken(getBrowserToken)) } },
  });
}
