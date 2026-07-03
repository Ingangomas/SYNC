"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Gantt from "frappe-gantt";
import "@/styles/frappe-gantt.css";
import { createClient } from "@/lib/supabase/client";

type Tipo = "zona" | "grupo" | "partida";
type Estado = "Pendiente" | "En Curso" | "Retrasado" | "Completado";

interface TaskRow {
  id: string;
  project_id: string;
  parent_id: string | null;
  tipo: Tipo;
  nombre: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  progreso: number;
  estado: Estado;
  orden: number;
  updated_by_email: string | null;
  updated_at: string;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysStr(dateStr: string, days: number) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function estadoClass(estado: Estado) {
  return (
    {
      Pendiente: "estado-pendiente",
      "En Curso": "estado-en-curso",
      Retrasado: "estado-retrasado",
      Completado: "estado-completado",
    }[estado] || "estado-pendiente"
  );
}

function buildOrderedList(rows: TaskRow[], collapsed: Set<string>): TaskRow[] {
  const byParent = new Map<string | null, TaskRow[]>();
  for (const r of rows) {
    const key = r.parent_id;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(r);
  }
  for (const list of byParent.values()) list.sort((a, b) => a.orden - b.orden);

  const result: TaskRow[] = [];
  function visit(parentId: string | null) {
    const children = byParent.get(parentId) || [];
    for (const child of children) {
      result.push(child);
      if (child.tipo !== "partida" && !collapsed.has(child.id)) {
        visit(child.id);
      }
    }
  }
  visit(null);
  return result;
}

export default function GanttBoard({ projectId }: { projectId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ganttRef = useRef<InstanceType<typeof Gantt> | null>(null);
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("v_tasks")
      .select("*")
      .eq("project_id", projectId);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setRows((data as TaskRow[]) ?? []);
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    load();
    const supabase = createClient();
    const channel = supabase
      .channel(`tasks-${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks", filter: `project_id=eq.${projectId}` },
        () => load()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, load]);

  const rowById = useRef<Map<string, TaskRow>>(new Map());

  const saveField = useCallback(
    async (id: string, fields: Partial<Pick<TaskRow, "fecha_inicio" | "fecha_fin" | "progreso" | "nombre">>) => {
      const supabase = createClient();
      const { error } = await supabase.from("tasks").update(fields).eq("id", id);
      if (error) setErrorMsg(error.message);
      await load();
    },
    [load]
  );

  const addTask = useCallback(
    async (tipo: Tipo, parentId: string | null, nombre: string, fechaInicio?: string, fechaFin?: string) => {
      const supabase = createClient();
      const siblings = rows.filter((r) => r.parent_id === parentId);
      const orden = (siblings.at(-1)?.orden ?? 0) + 10;
      const payload: Record<string, unknown> = { project_id: projectId, parent_id: parentId, tipo, nombre, orden };
      if (tipo === "partida") {
        payload.fecha_inicio = fechaInicio || todayStr();
        payload.fecha_fin = fechaFin || fechaInicio || todayStr();
      }
      const { error } = await supabase.from("tasks").insert(payload);
      if (error) setErrorMsg(error.message);
      await load();
    },
    [projectId, rows, load]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const supabase = createClient();
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) setErrorMsg(error.message);
      await load();
    },
    [load]
  );

  useEffect(() => {
    if (!containerRef.current || rows.length === 0) return;

    const ordered = buildOrderedList(rows, collapsed);
    rowById.current = new Map(rows.map((r) => [r.id, r]));

    const frappeTasks = ordered.map((r) => ({
      id: r.id,
      name: (r.tipo !== "partida" ? (collapsed.has(r.id) ? "▸ " : "▾ ") : "") + r.nombre,
      start: r.fecha_inicio ?? todayStr(),
      end: addDaysStr(r.fecha_fin ?? r.fecha_inicio ?? todayStr(), 1),
      progress: r.progreso,
      dependencies: "",
      custom_class: r.tipo === "zona" ? "fila-zona" : r.tipo === "grupo" ? "fila-grupo" : estadoClass(r.estado),
    }));

    containerRef.current.innerHTML = "";

    ganttRef.current = new Gantt(containerRef.current, frappeTasks, {
      view_mode: "Day",
      view_modes: ["Day", "Week", "Month"],
      bar_height: 22,
      padding: 14,
      ignore: ["weekend"],
      popup_on: "click",
      on_click: (task: { id: string }) => {
        const row = rowById.current.get(task.id);
        if (!row) return;
        if (row.tipo !== "partida") {
          setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(row.id)) next.delete(row.id);
            else next.add(row.id);
            return next;
          });
        }
      },
      on_date_change: (task: { id: string }, start: Date, end: Date) => {
        const row = rowById.current.get(task.id);
        if (!row || row.tipo !== "partida") {
          load(); // revierte visualmente filas de zona/grupo (son calculadas, no editables a mano)
          return;
        }
        const fecha_inicio = start.toISOString().slice(0, 10);
        const fecha_fin = addDaysStr(end.toISOString().slice(0, 10), -1);
        saveField(row.id, { fecha_inicio, fecha_fin });
      },
      on_progress_change: (task: { id: string }, progress: number) => {
        const row = rowById.current.get(task.id);
        if (!row || row.tipo !== "partida") {
          load();
          return;
        }
        saveField(row.id, { progreso: Math.round(progress) });
      },
      popup: ({ task, set_details, add_action }: {
        task: { id: string };
        set_details: (html: string) => void;
        add_action: (html: string, fn: () => void) => void;
      }) => {
        const row = rowById.current.get(task.id);
        if (!row) return;
        const modLine = row.updated_by_email
          ? `Ultima modificacion: <strong>${row.updated_by_email}</strong> el ${new Date(row.updated_at).toLocaleString("es-DO")}`
          : "Sin modificaciones registradas";
        set_details(`
          <div style="font-size:13px;line-height:1.5">
            <div>Estado: <strong>${row.estado}</strong></div>
            <div>${row.fecha_inicio ?? "?"} &rarr; ${row.fecha_fin ?? "?"}</div>
            <div style="color:#888;margin-top:4px">${modLine}</div>
          </div>
        `);

        if (row.tipo === "zona") {
          add_action("+ Agregar grupo", () => {
            const nombre = prompt("Nombre del nuevo grupo:");
            if (nombre) addTask("grupo", row.id, nombre);
          });
        }
        if (row.tipo === "grupo") {
          add_action("+ Agregar partida", () => {
            const nombre = prompt("Nombre de la partida:");
            if (!nombre) return;
            const fi = prompt("Fecha inicio (YYYY-MM-DD):", todayStr()) || todayStr();
            const ff = prompt("Fecha fin (YYYY-MM-DD):", fi) || fi;
            addTask("partida", row.id, nombre, fi, ff);
          });
        }
        add_action("Eliminar", () => {
          if (confirm(`¿Eliminar "${row.nombre}"${row.tipo !== "partida" ? " y todo lo que contiene" : ""}?`)) {
            deleteTask(row.id);
          }
        });
      },
    });
  }, [rows, collapsed, addTask, deleteTask, saveField, load]);

  async function handleAddZona() {
    const nombre = prompt("Nombre de la nueva zona:");
    if (nombre) addTask("zona", null, nombre);
  }

  if (loading) return <p>Cargando cronograma...</p>;

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div className="leyenda">
          <span><i style={{ background: "var(--estado-pendiente)" }} /> Pendiente</span>
          <span><i style={{ background: "var(--estado-en-curso)" }} /> En curso</span>
          <span><i style={{ background: "var(--estado-retrasado)" }} /> Retrasado</span>
          <span><i style={{ background: "var(--estado-completado)" }} /> Completado</span>
        </div>
        <button className="btn btn-primary" onClick={handleAddZona}>+ Nueva zona</button>
      </div>
      {errorMsg && <p style={{ color: "var(--estado-retrasado)" }}>{errorMsg}</p>}
      {rows.length === 0 ? (
        <p style={{ color: "var(--text-muted)" }}>Este proyecto no tiene partidas todavia. Crea una zona para empezar.</p>
      ) : (
        <div className="gantt-wrap" ref={containerRef} />
      )}
    </div>
  );
}
