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

// ---------- FASE 4: perfil de routing por modalidad ----------

// Clases del grafo OSM local (red-ciclista.json): "tierra" = caminos
// no pavimentados útiles para MTB/gravel; "rápidas" = calzadas con
// tráfico que cada modalidad tolera distinto. La red base (PENALTY +
// descuento de ciclovía) NO cambia: este factor multiplica.
const CLASES_TIERRA = new Set(["path", "track", "footway"]);
const CLASES_RAPIDAS = new Set(["primary", "primary_link", "secondary", "secondary_link"]);

/**
 * Sesgo de costo por modalidad para el A* del grafo LOCAL
 * (routing.ts FindRouteOpts.factorCls). Limitación honesta: solo
 * afecta la red local (cobertura fina del extracto cargado); OSRM
 * mantiene su único perfil bici público para el resto de la ciudad.
 *   · ruta: prefiere pavimento (senderos ×1.6)
 *   · mtb: busca senderos (×0.55), evita avenidas rápidas (×1.5)
 *   · gravel: mixto (senderos ×0.85, rápidas ×1.25)
 *   · urbano: ciclovía sí (×0.5), senderos no (×2.2)
 *   · cicloturismo: calles tranquilas (×0.9), nada de avenidas (×1.6)
 */
export function factorPorModalidad(m: Modalidad): (cls: string, ciclovia: boolean) => number {
  switch (m) {
    case "mtb":
      return (cls) => (CLASES_TIERRA.has(cls) ? 0.55 : CLASES_RAPIDAS.has(cls) ? 1.5 : 1);
    case "gravel":
      return (cls) => (CLASES_TIERRA.has(cls) ? 0.85 : CLASES_RAPIDAS.has(cls) ? 1.25 : 1);
    case "urbano":
      return (cls) => (CLASES_TIERRA.has(cls) ? 2.2 : cls === "cycleway" ? 0.5 : CLASES_RAPIDAS.has(cls) ? 1.4 : 1);
    case "cicloturismo":
      return (cls) =>
        CLASES_TIERRA.has(cls) ? 1.15 : CLASES_RAPIDAS.has(cls) ? 1.6 : cls === "residential" || cls === "living_street" ? 0.9 : 1;
    case "ruta":
    default:
      return (cls) => (CLASES_TIERRA.has(cls) ? 1.6 : 1);
  }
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
