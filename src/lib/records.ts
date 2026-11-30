// ============================================================
// records - FASE 5 (2026-11-30): récords personales del ciclista.
// ------------------------------------------------------------
// Máximos históricos sobre el historial LOCAL (rides GPS en bici que
// lleguen ya filtrados del consumidor): mayor distancia, mayor
// desnivel, mayor duración, mejor velocidad media en llano y mejor
// VAM — solo si el ride tiene métricas derivadas (los históricos
// anteriores a v1.13.16 siguen contando en distancia/desnivel/
// duración con los totales del resumen, nunca inventamos datos).
//
// Diferencia con los segmentos (segments.ts): los segmentos son
// mejores TIEMPOS por tramo geográfico; aquí son récords de la
// actividad completa. Sin clasificaciones competitivas (plan §6):
// nada cruza entre usuarios ni valida anti-fraude multiusuario.
// Funciones PURAS, testeables sin React ni localStorage.
// ============================================================

import type { RideSummary } from "./history";

export type RecordPersonal = {
  clave: "distancia" | "desnivel" | "duracion" | "velLlano" | "vam";
  valor: number;
  rideId: string;
  dateISO: string;
};

export type RecordsPersonales = {
  /** Mayor distancia de una actividad (km). */
  distancia: RecordPersonal | null;
  /** Mayor desnivel positivo acumulado (m). */
  desnivel: RecordPersonal | null;
  /** Mayor duración total (s). */
  duracion: RecordPersonal | null;
  /** Mejor velocidad media en llano según métricas (km/h); null sin métricas. */
  velLlano: RecordPersonal | null;
  /** Mejor VAM (m/h) según métricas; null sin métricas. */
  vam: RecordPersonal | null;
};

function maximo(
  rides: readonly RideSummary[],
  clave: RecordPersonal["clave"],
  valor: (r: RideSummary) => number
): RecordPersonal | null {
  let best: RideSummary | null = null;
  let bestV = 0;
  for (const r of rides) {
    const v = valor(r);
    // empate: gana el más reciente (la lista ya viene ordenada desc;
    // comparamos estricto > para conservar el PRIMERO encontrado = el más nuevo)
    if (v > bestV) {
      bestV = v;
      best = r;
    }
  }
  return best ? { clave, valor: Math.round(bestV * 10) / 10, rideId: best.id, dateISO: best.dateISO } : null;
}

/** Récords personales de la lista dada (ya filtrada: gps, no motorized,
 *  cuenta activa). Todos los campos pueden ser null con historial corto. */
export function recordsDe(rides: readonly RideSummary[]): RecordsPersonales {
  return {
    distancia: maximo(rides, "distancia", (r) => r.distanceKm),
    desnivel: maximo(rides, "desnivel", (r) => r.gainM),
    duracion: maximo(rides, "duracion", (r) => r.elapsedSec),
    velLlano: maximo(
      rides.filter((r) => (r.metrics?.flatAvgKmh ?? 0) > 0 && (r.metrics?.flatKm ?? 0) >= 5),
      "velLlano",
      (r) => r.metrics!.flatAvgKmh!
    ),
    vam: maximo(
      rides.filter((r) => (r.metrics?.vamMh ?? 0) > 0),
      "vam",
      (r) => r.metrics!.vamMh!
    ),
  };
}

/** Lista de récords no nulos, en orden de presentación para la UI. */
export function recordsLista(recs: RecordsPersonales): RecordPersonal[] {
  return [recs.distancia, recs.desnivel, recs.duracion, recs.velLlano, recs.vam].filter(
    (r): r is RecordPersonal => r !== null
  );
}
