import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { ReadyMade } from "./ready-made";

export default async function ReadyMadePage() {
  if (!(await getCurrentUser())) redirect("/auth/login");
  const db = await createClient();
  const { data } = await db.from("exercises").select("id, name").eq("is_default", true).throwOnError();
  return <ReadyMade exerciseIds={Object.fromEntries(data.map((e) => [e.name, e.id]))} />;
}
