// ============================================================
// comparativas - FASE 5 (2026-11-30): análisis comparativo del
// rendimiento personal.
// ------------------------------------------------------------
// Compara actividades entre sí, la MISMA ruta en fechas distintas
// y periodos diferentes. Todo PURAMENTE LOCAL (RideSummary del
// historial): sin ranking competitivo, sin server, sin Parquemet.
//
// Honestidad comparativa (plan §4): solo se marcan COMPARABLES las
// actividades con distancia similar (±12%) o que siguieron la
// misma ruta (routeRef.id); comparar una vuelta urbana con un
// ascenso de montaña engaña. Las métricas solo se comparan si
// AMBOS rides la tienen (metrics opcionales, rides históricos).
// ============================================================

import type { RideSummary } from "./history";

export type DeltaCampo = {
  /** valor a - valor b (unidades del campo). */
  delta: number;
  /** variación porcentual respecto a b (b != 0): (a-b)/b×100. */
  pct: number | null;
};

export type ComparacionRides = {
  comparable: boolean;
  /** motivo cuando NO son comparables. */
  motivo?: "distanciaDistinta" | "modalidadDistinta";
  /** id de ruta compartida si la comparación es por misma ruta. */
  mismaRuta?: string;
  campos: {
    distanciaKm: DeltaCampo;
    tiempoSec: DeltaCampo;
    velocidadAvg: DeltaCampo;
    desnivelM: DeltaCampo;
    velMax: DeltaCampo;
    /** Solo si ambos rides tienen metrics.movingSec. */
    tiempoMovimientoSec?: DeltaCampo;
  };
};

const LIMITE_MISMA_DIST_PCT = 12; // ±12% de distancia = comparable

function deltaDe(a: number, b: number): DeltaCampo {
  return { delta: a - b, pct: b !== 0 ? ((a - b) / b) * 100 : null };
}

/** Compara dos rides campo a campo. `mismaRuta` fuerza comparable. */
export function compararRides(a: RideSummary, b: RideSummary): ComparacionRides {
  const mismaRuta =
    a.routeRef && b.routeRef && a.routeRef.id === b.routeRef.id ? a.routeRef.id : undefined;
  const difDistPct = b.distanceKm > 0 ? Math.abs(a.distanceKm - b.distanceKm) / b.distanceKm * 100 : 100;
  const mismaMod = (a.modalidad ?? "ruta") === (b.modalidad ?? "ruta");
  let comparable = true;
  let motivo: ComparacionRides["motivo"];
  if (!mismaRuta && difDistPct > LIMITE_MISMA_DIST_PCT) {
    comparable = false;
    motivo = "distanciaDistinta";
  } else if (!mismaRuta && !mismaMod) {
    // modalidades distintas y recorridos distintos: comparación engañosa
    comparable = false;
    motivo = "modalidadDistinta";
  }
  const mov =
    a.metrics && b.metrics && a.metrics.movingSec > 0 && b.metrics.movingSec > 0
      ? deltaDe(a.metrics.movingSec, b.metrics.movingSec)
      : undefined;
  return {
    comparable,
    motivo,
    mismaRuta,
    campos: {
      distanciaKm: deltaDe(a.distanceKm, b.distanceKm),
      tiempoSec: deltaDe(a.elapsedSec, b.elapsedSec),
      velocidadAvg: deltaDe(a.avgKmh, b.avgKmh),
      desnivelM: deltaDe(a.gainM, b.gainM),
      velMax: deltaDe(a.maxKmh, b.maxKmh),
      ...(mov ? { tiempoMovimientoSec: mov } : {}),
    },
  };
}

/** Rutas pedaleadas ≥2 veces (routeRef): primera vs última — la
 *  evolución real sobre el MISMO recorrido. Ordenada por mejora de
 *  velocidad media (la mayor mejora primero). Sin ranking público:
 *  es progreso personal. */
export type EvolucionRuta = {
  rutaId: string;
  nombre: string;
  intentos: number;
  /** velocidad media primera → última (km/h) y su delta pct. */
  velocidadPrimera: number;
  velocidadUltima: number;
  mejoraPct: number;
  /** fecha del último intento (para mostrar "hace X"). */
  ultimaFecha: string;
};

export function evolucionPorRuta(rides: readonly RideSummary[]): EvolucionRuta[] {
  const grupos = new Map<string, RideSummary[]>();
  for (const r of rides) {
    if (!r.routeRef?.id || r.source !== "gps" || r.motorized) continue;
    const g = grupos.get(r.routeRef.id) ?? [];
    g.push(r);
    grupos.set(r.routeRef.id, g);
  }
  const out: EvolucionRuta[] = [];
  for (const [rutaId, g] of grupos) {
    if (g.length < 2) continue;
    const orden = [...g].sort((x, y) => x.dateISO.localeCompare(y.dateISO));
    const primera = orden[0];
    const ultima = orden[orden.length - 1];
    if (primera.avgKmh <= 0) continue;
    out.push({
      rutaId,
      nombre: ultima.routeRef?.nombre ?? rutaId,
      intentos: orden.length,
      velocidadPrimera: Math.round(primera.avgKmh * 10) / 10,
      velocidadUltima: Math.round(ultima.avgKmh * 10) / 10,
      mejoraPct: Math.round(((ultima.avgKmh - primera.avgKmh) / primera.avgKmh) * 1000) / 10,
      ultimaFecha: ultima.dateISO,
    });
  }
  out.sort((x, y) => y.mejoraPct - x.mejoraPct);
  return out;
}

export type ComparacionPeriodos = {
  /** días que abarca cada periodo (ventana comparada). */
  dias: number;
  actual: { km: number; viajes: number; tiempoSec: number; gainM: number };
  anterior: { km: number; viajes: number; tiempoSec: number; gainM: number };
  /** variación de km actual vs anterior (pct). */
  kmPct: number | null;
};

function totalesDe(rides: readonly RideSummary[]): ComparacionPeriodos["actual"] {
  return {
    km: rides.reduce((a, r) => a + r.distanceKm, 0),
    viajes: rides.length,
    tiempoSec: rides.reduce((a, r) => a + r.elapsedSec, 0),
    gainM: rides.reduce((a, r) => a + r.gainM, 0),
  };
}

/**
 * Ventana móvil de `dias` contra la ventana anterior equivalente
 * (hoy-...hoy-dias vs hoy-dias-...hoy-2·dias). Solo rides GPS en bici
 * que lleguen filtrados (bikeOnly en el consumidor). Función PURA:
 * `ahora` inyectable para pruebas deterministas.
 */
export function compararPeriodos(
  rides: readonly RideSummary[],
  dias: number,
  ahora: Date = new Date()
): ComparacionPeriodos {
  const fin = ahora.getTime();
  const corte = fin - dias * 86400_000;
  const corteAnt = corte - dias * 86400_000;
  const actual = totalesDe(rides.filter((r) => {
    const t = new Date(r.dateISO).getTime();
    return t > corte && t <= fin;
  }));
  const anterior = totalesDe(rides.filter((r) => {
    const t = new Date(r.dateISO).getTime();
    return t > corteAnt && t <= corte;
  }));
  return {
    dias,
    actual,
    anterior,
    kmPct: anterior.km > 0 ? ((actual.km - anterior.km) / anterior.km) * 100 : null,
  };
}

/**
 * Frecuencia de actividad: viajes pedaleados por semana en las
 * últimas `semanas` (semana natural lunes-domingo, TZ local).
 * Devuelve una fila por semana (la más reciente al final).
 */
export function frecuenciaSemanal(
  rides: readonly RideSummary[],
  semanas: number,
  ahora: Date = new Date()
): { inicioISO: string; viajes: number; km: number }[] {
  const fin = new Date(ahora);
  const dia = (fin.getDay() + 6) % 7; // lunes = 0
  fin.setDate(fin.getDate() - dia); // lunes de la semana actual
  fin.setHours(0, 0, 0, 0);
  const out: { inicioISO: string; viajes: number; km: number }[] = [];
  for (let i = semanas - 1; i >= 0; i--) {
    const ini = new Date(fin.getTime() - i * 7 * 86400_000);
    const finSem = new Date(ini.getTime() + 7 * 86400_000);
    const de = rides.filter((r) => {
      const t = new Date(r.dateISO).getTime();
      return t >= ini.getTime() && t < finSem.getTime();
    });
    out.push({
      inicioISO: ini.toISOString().slice(0, 10),
      viajes: de.length,
      km: Math.round(de.reduce((a, r) => a + r.distanceKm, 0) * 10) / 10,
    });
  }
  return out;
}
