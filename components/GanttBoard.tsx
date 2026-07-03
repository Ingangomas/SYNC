"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

const PROGRESO_OPTS = [0, 10, 25, 50, 75, 90, 100];

// Columnas fijas identicas al Excel (Item, Partida, Fecha Inicio, Fecha Fin, Dias,
// % Avance, Estado) + una columna de accion + la linea de tiempo (equivalente a la
// cuadricula diaria del Excel), todo dentro de la MISMA fila para que la barra
// aparezca siempre pegada a sus datos, igual que en el Excel original.
const GRID_COLUMNS = "44px minmax(200px,1.6fr) 116px 116px 50px 84px 96px 34px minmax(240px,2.4fr)";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysStr(dateStr: string, days: number) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Igual que la columna "Dias" del Excel: =FechaFin-FechaInicio+1
function diasInclusive(inicio: string | null, fin: string | null) {
  if (!inicio || !fin) return "";
  const a = new Date(inicio + "T00:00:00");
  const b = new Date(fin + "T00:00:00");
  return Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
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

// Posicion (%) de una fecha dentro del rango [start, end] del proyecto —
// es el equivalente matematico a "en que columna de dia cae esta fecha" del Excel.
function pctInRange(dateStr: string, start: string, end: string) {
  const s = new Date(start + "T00:00:00").getTime();
  const e = new Date(end + "T00:00:00").getTime();
  const d = new Date(dateStr + "T00:00:00").getTime();
  if (e <= s) return 0;
  return Math.min(100, Math.max(0, ((d - s) / (e - s)) * 100));
}

export default function GanttBoard({ projectId }: { projectId: string }) {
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

  // Orden visual: exactamente el mismo criterio del Excel (Zona -> Grupo -> Partida
  // en el orden "orden" asignado, que replica la secuencia original del presupuesto),
  // respetando colapsado.
  const ordered = useMemo(() => buildOrderedList(rows, collapsed), [rows, collapsed]);

  // Numeracion "Item" igual que en el Excel: correlativo 1..N solo sobre partidas.
  const itemNumbers = useMemo(() => {
    const map = new Map<string, number>();
    let n = 0;
    for (const r of ordered) {
      if (r.tipo === "partida") {
        n += 1;
        map.set(r.id, n);
      }
    }
    return map;
  }, [ordered]);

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

  function toggleCollapse(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Rango total del cronograma (equivalente al calendario de columnas del Excel),
  // calculado a partir de las fechas reales de las partidas.
  const calRange = useMemo(() => {
    const partidas = rows.filter((r) => r.tipo === "partida" && r.fecha_inicio && r.fecha_fin);
    if (partidas.length === 0) {
      const t = todayStr();
      return { start: t, end: addDaysStr(t, 30) };
    }
    let start = partidas[0].fecha_inicio as string;
    let end = partidas[0].fecha_fin as string;
    for (const p of partidas) {
      if ((p.fecha_inicio as string) < start) start = p.fecha_inicio as string;
      if ((p.fecha_fin as string) > end) end = p.fecha_fin as string;
    }
    return { start, end };
  }, [rows]);

  const monthTicks = useMemo(() => {
    const ticks: { pct: number; label: string }[] = [];
    const startD = new Date(calRange.start + "T00:00:00");
    const endD = new Date(calRange.end + "T00:00:00");
    const d = new Date(startD);
    d.setDate(1);
    if (d < startD) d.setMonth(d.getMonth() + 1);
    while (d <= endD) {
      const ds = d.toISOString().slice(0, 10);
      ticks.push({
        pct: pctInRange(ds, calRange.start, calRange.end),
        label: d.toLocaleDateString("es-DO", { month: "short" }),
      });
      d.setMonth(d.getMonth() + 1);
    }
    return ticks;
  }, [calRange]);

  const todayPct = pctInRange(todayStr(), calRange.start, calRange.end);

  function barFor(r: TaskRow) {
    if (!r.fecha_inicio || !r.fecha_fin) return null;
    const left = pctInRange(r.fecha_inicio, calRange.start, calRange.end);
    const right = pctInRange(addDaysStr(r.fecha_fin, 1), calRange.start, calRange.end);
    const width = Math.max(right - left, 1.2);
    return { left, width };
  }

  function TimelineCell({ children }: { children?: React.ReactNode }) {
    return (
      <div className="cg-timeline">
        {monthTicks.map((t, i) => (
          <div key={i} className="cg-tick" style={{ left: `${t.pct}%` }} />
        ))}
        {todayPct >= 0 && todayPct <= 100 && <div className="cg-today" style={{ left: `${todayPct}%` }} />}
        {children}
      </div>
    );
  }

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
        <div className="cronograma-grid-wrap">
          <div className="cronograma-grid" style={{ gridTemplateColumns: GRID_COLUMNS }}>
            <div className="cg-head">Item</div>
            <div className="cg-head">Partida</div>
            <div className="cg-head">Fecha inicio</div>
            <div className="cg-head">Fecha fin</div>
            <div className="cg-head">Dias</div>
            <div className="cg-head">% Avance</div>
            <div className="cg-head">Estado</div>
            <div className="cg-head"></div>
            <div className="cg-head" style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: 4 }}>{calRange.start}</span>
              <span style={{ position: "absolute", right: 4 }}>{calRange.end}</span>
            </div>

            {ordered.map((r) => {
              if (r.tipo !== "partida") {
                const isZona = r.tipo === "zona";
                const bg = isZona ? "#1d1d1f" : "#e5e5ea";
                const color = isZona ? "#fff" : "var(--text)";
                const bar = barFor(r);
                const barColor = isZona ? "var(--accent)" : "#9a9aa0";
                return (
                  <div key={r.id} style={{ display: "contents" }}>
                    <div
                      className="cg-cell cg-banner"
                      style={{ gridColumn: "span 5", background: bg, color, cursor: "pointer" }}
                      onClick={() => toggleCollapse(r.id)}
                    >
                      <span className="cg-toggle">{collapsed.has(r.id) ? "▸" : "▾"}</span>
                      <input
                        key={r.id}
                        defaultValue={r.nombre}
                        style={{ color, fontWeight: 600 }}
                        onBlur={(e) => {
                          if (e.target.value.trim() && e.target.value !== r.nombre) {
                            saveField(r.id, { nombre: e.target.value.trim() });
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                    <div className="cg-cell cg-banner" style={{ background: bg, color, textAlign: "center", fontWeight: 600 }}>
                      {r.progreso}%
                    </div>
                    <div className="cg-cell cg-banner" style={{ background: bg }}>
                      <span className={estadoClass(r.estado)} style={{ background: `var(--${estadoClass(r.estado)})` }}>
                        {r.estado}
                      </span>
                    </div>
                    <div className="cg-cell cg-banner" style={{ background: bg, textAlign: "center" }}>
                      {isZona && (
                        <button
                          className="mini-btn"
                          title="Agregar grupo"
                          onClick={() => {
                            const nombre = prompt("Nombre del nuevo grupo:");
                            if (nombre) addTask("grupo", r.id, nombre);
                          }}
                        >
                          +
                        </button>
                      )}
                      {!isZona && (
                        <button
                          className="mini-btn"
                          title="Agregar partida"
                          onClick={() => {
                            const nombre = prompt("Nombre de la partida:");
                            if (!nombre) return;
                            const fi = prompt("Fecha inicio (YYYY-MM-DD):", todayStr()) || todayStr();
                            const ff = prompt("Fecha fin (YYYY-MM-DD):", fi) || fi;
                            addTask("partida", r.id, nombre, fi, ff);
                          }}
                        >
                          +
                        </button>
                      )}
                    </div>
                    <div className="cg-cell cg-banner" style={{ background: bg, padding: "6px 8px" }}>
                      <TimelineCell>
                        {bar && (
                          <div
                            className="cg-bar"
                            style={{ left: `${bar.left}%`, width: `${bar.width}%`, background: barColor }}
                          />
                        )}
                      </TimelineCell>
                    </div>
                  </div>
                );
              }

              const dias = diasInclusive(r.fecha_inicio, r.fecha_fin);
              const bar = barFor(r);
              return (
                <div key={r.id} style={{ display: "contents" }}>
                  <div className="cg-cell" style={{ textAlign: "center", color: "var(--text-muted)" }}>
                    {itemNumbers.get(r.id)}
                  </div>
                  <div className="cg-cell">
                    <input
                      key={r.id}
                      defaultValue={r.nombre}
                      onBlur={(e) => {
                        if (e.target.value.trim() && e.target.value !== r.nombre) {
                          saveField(r.id, { nombre: e.target.value.trim() });
                        }
                      }}
                    />
                  </div>
                  <div className="cg-cell">
                    <input
                      type="date"
                      value={r.fecha_inicio ?? ""}
                      onChange={(e) => e.target.value && saveField(r.id, { fecha_inicio: e.target.value })}
                    />
                  </div>
                  <div className="cg-cell">
                    <input
                      type="date"
                      value={r.fecha_fin ?? ""}
                      onChange={(e) => e.target.value && saveField(r.id, { fecha_fin: e.target.value })}
                    />
                  </div>
                  <div className="cg-cell" style={{ textAlign: "center", color: "var(--text-muted)" }}>
                    {dias}
                  </div>
                  <div className="cg-cell">
                    <select value={r.progreso} onChange={(e) => saveField(r.id, { progreso: Number(e.target.value) })}>
                      {!PROGRESO_OPTS.includes(r.progreso) && <option value={r.progreso}>{r.progreso}%</option>}
                      {PROGRESO_OPTS.map((p) => (
                        <option key={p} value={p}>
                          {p}%
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="cg-cell">
                    <span className={estadoClass(r.estado)} style={{ background: `var(--${estadoClass(r.estado)})` }}>
                      {r.estado}
                    </span>
                  </div>
                  <div className="cg-cell" style={{ textAlign: "center" }}>
                    <button
                      className="mini-btn mini-btn-danger"
                      title="Eliminar"
                      onClick={() => {
                        if (confirm(`¿Eliminar "${r.nombre}"?`)) deleteTask(r.id);
                      }}
                    >
                      ×
                    </button>
                  </div>
                  <div className="cg-cell" style={{ padding: "6px 8px" }}>
                    <TimelineCell>
                      {bar && (
                        <div
                          className="cg-bar"
                          style={{ left: `${bar.left}%`, width: `${bar.width}%`, background: `var(--${estadoClass(r.estado)})` }}
                        />
                      )}
                    </TimelineCell>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
