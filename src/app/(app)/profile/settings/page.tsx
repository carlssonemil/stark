import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { SettingsClient } from "./settings-client";

export const metadata = { title: "Settings | Stark" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();
  const { data } = await db.from("profiles").select("display_name").eq("id", user.id).single().throwOnError();
  return <SettingsClient name={data.display_name ?? ""} email={user.email ?? ""} />;
}
