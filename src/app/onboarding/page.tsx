import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { Setup } from "./setup";

export const metadata = { title: "Welcome | Stark" };

export default async function OnboardingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  // Going through it again would overwrite your settings
  const db = await createClient();
  const { data } = await db.from("profiles").select("onboarded").eq("id", user.id).maybeSingle().throwOnError();
  if (data?.onboarded) redirect("/");
  return <Setup />;
}
