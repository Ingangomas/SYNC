import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NuevoProyectoForm from "./NuevoProyectoForm";
import SignOutButton from "@/components/SignOutButton";

export default async function ProyectosPage() {
  const supabase = await createClient();
  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, nombre, fecha_inicio, fecha_fin_objetivo")
    .order("created_at", { ascending: false });

  return (
    <div className="page">
      <div className="topbar">
        <div className="brand-row">
          {/* TODO: reemplazar por <img src="/logo-angote.png" alt="Angote Constructora" style={{ width: 34, height: 34, borderRadius: 9 }} /> */}
          <div className="brand-mark">S</div>
          <div>
            <span className="brand-name">Sync</span>
            <h1 style={{ fontSize: 15, fontWeight: 400, color: "var(--text-muted)", marginTop: 2 }}>Mis proyectos</h1>
          </div>
        </div>
        <SignOutButton />
      </div>

      <NuevoProyectoForm />

      {error && <p style={{ color: "var(--estado-retrasado)" }}>Error cargando proyectos: {error.message}</p>}

      <div className="project-list">
        {projects?.map((p) => (
          <Link key={p.id} href={`/proyectos/${p.id}`} className="project-item">
            <strong>{p.nombre}</strong>
            <span style={{ color: "var(--text-muted)", fontSize: 13 }}>
              {p.fecha_inicio ?? "?"} → {p.fecha_fin_objetivo ?? "?"}
            </span>
          </Link>
        ))}
        {projects && projects.length === 0 && (
          <p style={{ color: "var(--text-muted)" }}>Aun no tienes proyectos. Crea el primero arriba.</p>
        )}
      </div>
    </div>
  );
}
