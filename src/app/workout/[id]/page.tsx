import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { WorkoutScreen } from "./workout-screen";

export default async function WorkoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pick?: string }>;
}) {
  const { id } = await params;
  const { pick } = await searchParams;
  const db = await createClient();

  const user = await getCurrentUser();

  if (!user) redirect("/auth/login");

  const { data: session } = await db
    .from("workout_sessions")
    .select("id, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()
    .throwOnError();

  if (!session) notFound();
  if (session.status === "completed") redirect("/");

  return <WorkoutScreen sessionId={id} pickFirst={pick !== undefined} />;
}
