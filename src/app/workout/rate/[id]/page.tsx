import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { fetchWorkout, workoutSegments } from "@/lib/workout/fetch-workout";
import { RatingClient } from "./rating-client";

export default async function RatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ changed?: string; skipped?: string; from?: string }>;
}) {
  const { id } = await params;
  const { changed, skipped, from } = await searchParams;

  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const workout = await fetchWorkout(id, user.id, await createClient());
  if (!workout) notFound();
  if (workout.status !== "completed") redirect(`/workout/${id}`);

  // The summary shows a new achievement first, and asks what to do with the template.
  const query = new URLSearchParams({
    ...(from !== "summary" && { new: "1" }),
    ...(changed && { changed: "1" }),
    ...(changed && typeof skipped === "string" && { skipped }),
  }).toString();

  return (
    <RatingClient
      sessionId={id}
      next={from === "history" ? `/history/${id}` : `/workout/summary/${id}${query && `?${query}`}`}
      rating={workout.rating}
      note={workout.note}
      segments={workoutSegments(workout)}
    />
  );
}
