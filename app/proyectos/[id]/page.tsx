import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GanttBoard from "@/components/GanttBoard";

export default async function ProyectoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, nombre, fecha_inicio, fecha_fin_objetivo")
    .eq("id", id)
    .single();

  if (error || !project) notFound();

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <Link href="/proyectos" style={{ fontSize: 13 }}>&larr; Mis proyectos</Link>
          <h1 style={{ marginTop: 4 }}>{project.nombre}</h1>
        </div>
      </div>
      <GanttBoard projectId={project.id} />
    </div>
  );
}
