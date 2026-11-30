// ============================================================
// modalidades - FASE 3 (2026-11-30): modelo de actividades y
// modalidades ciclistas.
// ------------------------------------------------------------
// Una ACTIVIDAD (ride) tiene una MODALIDAD y opcionalmente un
// TIPO DE TERRENO. Son conceptos separados: una salida MTB puede
// pisar asfalto y una gravel combina superficies.
//
//   · Modalidad: ruta | mtb | gravel | urbano | cicloturismo
//     (se selecciona al iniciar; se recuerda la última usada;
//      reclassificable a posteriori vía PATCH /api/rides).
//   · Terreno: asfalto | tierra | mixto | sendero (opcional).
//
// Compatibilidad histórica: los rides ANTERIORES no traen el campo
// — modalidadDe(undefined) devuelve MODALIDAD_DEFAULT ("ruta"), el
// mismo default del schema Prisma (columna NOT NULL DEFAULT 'ruta').
//
// Configuración del ciclocomputador por modalidad: SOLO métricas
// con fuente de datos real hoy (FASE 2: FC y CSC; motor: velocidad,
// distancia, tiempo, desnivel, pendiente; navegación FASE 4).
// Sin cadencia/potencia no existentes, sin promesas de métricas
// que la app no mide. Un solo motor GPS; aquí no vive lógica de
// captura, solo PRIORIZACIÓN de pantalla.
// Nada de esto depende de Parquemet ni condiciona al motor.
// ============================================================

export const MODALIDADES = ["ruta", "mtb", "gravel", "urbano", "cicloturismo"] as const;
export type Modalidad = (typeof MODALIDADES)[number];

export const TERRENOS = ["asfalto", "tierra", "mixto", "sendero"] as const;
export type Terreno = (typeof TERRENOS)[number];

/** Default para rides nuevos Y para registros históricos sin campo. */
export const MODALIDAD_DEFAULT: Modalidad = "ruta";

/** true si `v` es una modalidad válida (para saneo en API/UI). */
export function esModalidad(v: unknown): v is Modalidad {
  return typeof v === "string" && (MODALIDADES as readonly string[]).includes(v);
}

/** Normaliza cualquier entrada (API, storage, server) a Modalidad:
 *  inválido/ausente → MODALIDAD_DEFAULT (compatibilidad histórica). */
export function modalidadDe(v: unknown): Modalidad {
  return esModalidad(v) ? v : MODALIDAD_DEFAULT;
}

/** true si `v` es un terreno válido. */
export function esTerreno(v: unknown): v is Terreno {
  return typeof v === "string" && (TERRENOS as readonly string[]).includes(v);
}

/** Normaliza entrada a Terreno; undefined = sin terreno declarado. */
export function terrenoDe(v: unknown): Terreno | undefined {
  return esTerreno(v) ? v : undefined;
}

// ---------- última modalidad usada (recordar en el inicio) ----------

const LS_KEY = "cumbre30-modalidad-v1";

export function modalidadActual(): Modalidad {
  try {
    return modalidadDe(localStorage.getItem(LS_KEY));
  } catch {
    return MODALIDAD_DEFAULT;
  }
}

export function guardarModalidadActual(m: Modalidad): void {
  try {
    localStorage.setItem(LS_KEY, m);
  } catch {
    // sin almacenamiento: la sesión recuerda igual en memoria
  }
}

// ---------- configuración del computador por modalidad ----------

/** Métricas que la app SABE medir hoy (fuente real):
 *  velocidad/distancia/tiempo/desnivel/pendiente → motor GPS;
 *  fc → sensor HRM; cadencia → biela CSC (FASE 2);
 *  navegacion → motor de navegación (ruta proyectada/menú). */
export type MetricaClave =
  | "velocidad"
  | "distancia"
  | "tiempo"
  | "fc"
  | "cadencia"
  | "desnivel"
  | "pendiente"
  | "navegacion";

/** Prioridad de métricas por modalidad (las 3 primeras = panel
 *  principal; el resto complementa si la fuente está disponible).
 *  Configuración inicial propuesta del plan, recortada a lo que
 *  tiene fuente hoy. */
export const METRICAS_POR_MODALIDAD: Record<Modalidad, MetricaClave[]> = {
  ruta: ["velocidad", "distancia", "tiempo", "fc", "cadencia"],
  mtb: ["velocidad", "distancia", "desnivel", "pendiente", "tiempo"],
  gravel: ["velocidad", "distancia", "desnivel", "tiempo", "navegacion"],
  urbano: ["velocidad", "tiempo", "distancia", "navegacion"],
  cicloturismo: ["distancia", "tiempo", "desnivel", "navegacion"],
};

export function metricasPrioritarias(m: Modalidad): MetricaClave[] {
  return METRICAS_POR_MODALIDAD[m];
}

// ---------- filtros (historial / estadísticas) ----------

export type FiltroModalidad = Modalidad | "todas";

/** Filtra una lista de rides por modalidad. Los rides históricos
 *  sin campo cuentan como MODALIDAD_DEFAULT (misma regla del
 *  schema) — así el filtro "ruta" incluye el pasado sin migrar nada.
 *  Función PURA: testeable sin React. */
export function filtrarPorModalidad<T extends { modalidad?: string }>(
  rides: readonly T[],
  filtro: FiltroModalidad
): T[] {
  if (filtro === "todas") return [...rides];
  const objetivo = modalidadDe(filtro);
  return rides.filter((r) => modalidadDe(r.modalidad) === objetivo);
}

/** Etiqueta i18n de la modalidad (clave mod.*) y del terreno (ter.*). */
export function claveI18nModalidad(m: Modalidad): string {
  return `modc.${m}`;
}

export function claveI18nTerreno(t: Terreno): string {
  return `ter.${t}`;
}
