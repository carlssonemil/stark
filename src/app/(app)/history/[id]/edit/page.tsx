import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { toLocalInput } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { fetchWorkout } from "@/lib/workout/fetch-workout";
import { EditClient } from "./edit-client";

export default async function EditWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const workout = await fetchWorkout(id, user.id, await createClient());
  if (!workout) notFound();
  if (workout.status !== "completed") redirect(`/workout/${id}`);
  const timeZone = await getTimeZone();
  return <EditClient workout={workout} timeZone={timeZone} now={toLocalInput(new Date(), timeZone)} />;
}
