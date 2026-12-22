import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { fetchAll } from "@/lib/db/fetch-all";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { WeightList } from "./weight-list";

export const metadata = { title: "Body weight | Stark" };

export default async function WeightPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();
  const [rows, timeZone] = await Promise.all([
    fetchAll<{ id: string; weight: number; logged_at: string }>((from, to) =>
      db
        .from("body_weight_logs")
        .select("id, weight, logged_at")
        .eq("user_id", user.id)
        .order("logged_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    getTimeZone(),
  ]);
  return (
    <WeightList
      logs={rows.map((r) => ({ id: r.id, weight: Number(r.weight), loggedAt: r.logged_at }))}
      timeZone={timeZone}
      today={dayKey(new Date(), timeZone)}
    />
  );
}
