import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { TemplateEditor } from "./template-editor";

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (id === "new") return <TemplateEditor template={null} />;

  const db = await createClient();
  const { data } = await db
    .from("workout_templates")
    .select("id, name, randomize_order, template_exercises(id, exercise_id, superset_group, target_sets, exercises(name))")
    .eq("id", id)
    .eq("user_id", user.id)
    .order("order", { referencedTable: "template_exercises" })
    .maybeSingle()
    .throwOnError();
  if (!data) notFound();

  return (
    <TemplateEditor
      template={{
        id: data.id,
        name: data.name,
        shuffle: data.randomize_order,
        exercises: data.template_exercises.map((e) => ({
          id: e.id,
          exerciseId: e.exercise_id,
          name: (e.exercises as unknown as { name: string } | null)?.name ?? "",
          supersetGroup: e.superset_group,
          sets: e.target_sets,
        })),
      }}
    />
  );
}
