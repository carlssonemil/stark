import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { RatingClient } from "./rating-client";

export default async function RatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const { data: session } = await supabase
    .from("workout_sessions")
    .select("id, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!session) notFound();
  if (session.status !== "completed") redirect(`/workout/${id}`);

  return <RatingClient sessionId={id} />;
}
