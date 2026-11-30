// ============================================================
// tests/fase3-modalidades.test.ts — FASE 3 (2026-11-30)
// Modelo de actividades y modalidades ciclistas:
//   1. modalidades.ts: listas cerradas, normalización (default
//      "ruta" para históricos/inválidos), terrenos opcionales.
//   2. Configuración por modalidad: SOLO métricas con fuente real.
//   3. filtrarPorModalidad: historial/estadísticas puras.
//   4. Persistencia: RideSummary ampliado, rideToPayload whitelist,
//      mergeServerRides (server→local), schema Prisma + migración
//      PURAMENTE ADITIVA (sin DROP), API POST/PATCH saneada.
//   5. UX: selección en RideView (recordar última), badges en
//      historial, filtro en estadísticas, share público.
// Ejecutar:  npx tsx tests/fase3-modalidades.test.ts
// ============================================================

import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import {
  MODALIDADES,
  TERRENOS,
  MODALIDAD_DEFAULT,
  esModalidad,
  modalidadDe,
  esTerreno,
  terrenoDe,
  metricasPrioritarias,
  METRICAS_POR_MODALIDAD,
  filtrarPorModalidad,
  claveI18nModalidad,
  type Modalidad,
} from "../src/lib/modalidades";
import { mergeServerRides, type ServerRide } from "../src/lib/cloudSync";
import type { RideSummary } from "../src/lib/history";
import { t } from "../src/lib/i18n";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
function leer(rel: string): string {
  return readFileSync(join(RAIZ, rel), "utf-8");
}

let pass = 0;
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  pass++;
  console.log(`  ✓ ${msg}`);
}

// ---------- 1. modalidades y terrenos ----------

console.log("\n[1] Modalidades: listas cerradas y normalización");
{
  assert.deepEqual([...MODALIDADES], ["ruta", "mtb", "gravel", "urbano", "cicloturismo"], "modalidades del plan");
  ok(MODALIDAD_DEFAULT === "ruta", "default = ruta (compatibilidad histórica)");
  assert.deepEqual([...TERRENOS], ["asfalto", "tierra", "mixto", "sendero"], "terrenos del plan");
  for (const m of MODALIDADES) ok(esModalidad(m), `esModalidad(${m}) true`);
  ok(!esModalidad("biciDeCarrera"), "modalidad inventada → false");
  ok(!esModalidad(undefined) && !esModalidad(null), "ausente → false");
  ok(modalidadDe("mtb") === "mtb", "modalidadDe válida pasa tal cual");
  ok(modalidadDe(undefined) === "ruta" && modalidadDe("xyz") === "ruta", "modalidadDe: inválido/ausente → default (rides históricos)");
  ok(esTerreno("tierra") && !esTerreno("cemento"), "esTerreno lista cerrada");
  ok(terrenoDe("sendero") === "sendero", "terrenoDe válida pasa");
  ok(terrenoDe(undefined) === undefined && terrenoDe("nope") === undefined, "terrenoDe: inválido/ausente → undefined");
}

// ---------- 2. configuración por modalidad ----------

console.log("\n[2] Config del computador por modalidad (solo métricas con fuente)");
{
  const FUENTES: string[] = ["velocidad", "distancia", "tiempo", "fc", "cadencia", "desnivel", "pendiente", "navegacion"];
  for (const m of MODALIDADES) {
    const conf = METRICAS_POR_MODALIDAD[m as Modalidad];
    ok(Array.isArray(conf) && conf.length >= 4, `${m}: configuración presente (${conf.length} métricas)`);
    ok(conf.every((c) => FUENTES.includes(c)), `${m}: sin métricas sin fuente real`);
    ok(conf[0] === "velocidad" || conf[0] === "distancia" || conf[0] === "tiempo", `${m}: las esenciales primero`);
  }
  assert.deepEqual(metricasPrioritarias("mtb").slice(0, 3), ["velocidad", "distancia", "desnivel"], "MTB prioriza desnivel");
  assert.deepEqual(metricasPrioritarias("cicloturismo").slice(0, 3), ["distancia", "tiempo", "desnivel"], "Cicloturismo prioriza distancia");
  ok(!JSON.stringify(METRICAS_POR_MODALIDAD).includes("potencia"), "sin potencia (no existe sensor): no se promete");
}

// ---------- 3. filtro puro ----------

console.log("\n[3] filtrarPorModalidad (historial/estadísticas)");
{
  const rides = [
    { id: "1", modalidad: "mtb" },
    { id: "2", modalidad: "ruta" },
    { id: "3" }, // histórico sin campo → ruta
    { id: "4", modalidad: "mtb" },
    { id: "5", modalidad: "inventada" }, // inválida → ruta
  ];
  ok(filtrarPorModalidad(rides, "todas").length === 5, '"todas" no filtra');
  ok(filtrarPorModalidad(rides, "mtb").map((r) => r.id).join() === "1,4", "filtro mtb exacto");
  ok(filtrarPorModalidad(rides, "ruta").map((r) => r.id).join() === "2,3,5", "filtro ruta incluye históricos e inválidos (default)");
  ok(filtrarPorModalidad(rides, "gravel").length === 0, "filtro sin coincidencias → vacío");
}

// ---------- 4. persistencia compatible ----------

console.log("\n[4] Persistencia: summary, payload, merge, schema y API");
{
  // mergeServerRides: server→local con normalización
  const server: ServerRide[] = [
    {
      id: "srv-1", clientId: "ride-abc", dateISO: "2026-11-29T10:00:00.000Z", source: "gps",
      distanceKm: 21.1, maxKmh: 44, maxInParkKmh: null, inParkKm: 0, motorized: false,
      avgKmh: 22.5, elapsedSec: 3376, gainM: 410, overLimitSec: 0,
      modalidad: "gravel", terreno: "mixto",
    },
    {
      id: "srv-2", dateISO: "2026-11-28T10:00:00.000Z", source: "gps",
      distanceKm: 10, maxKmh: 30, avgKmh: 20, elapsedSec: 1800, gainM: 100, overLimitSec: 0,
      // sin modalidad (server viejo)
    },
    {
      id: "srv-3", dateISO: "2026-11-27T10:00:00.000Z", source: "gps",
      distanceKm: 5, maxKmh: 25, avgKmh: 18, elapsedSec: 1000, gainM: 50, overLimitSec: 0,
      modalidad: "modalidad-forged", terreno: "terreno-forged",
    },
  ];
  const local: RideSummary[] = [];
  const { list, added } = mergeServerRides(local, server, "  Ciclista@Example.COM ");
  ok(added === 3 && list.length === 3, "los 3 rides del server se fusionan");
  const g = list.find((r) => r.id === "ride-abc");
  ok(g?.modalidad === "gravel" && g?.terreno === "mixto", "modalidad/terreno del server llegan al local");
  const v = list.find((r) => r.id === "srv-srv-2") // id local = srv-<id server>;
  ok(v?.modalidad === "ruta" && v?.terreno === undefined, "ride de server viejo sin modalidad → default");
  const f = list.find((r) => r.id === "srv-srv-3");
  ok(f?.modalidad === "ruta" && f?.terreno === undefined, "valores forjados del server se normalizan al default");
  ok(list.every((r) => r.account === "ciclista@example.com"), "email normalizado como siempre");

  // rideToPayload (whitelist textual): modalidad viaja al server
  const sync = leer("src/lib/sync.ts");
  ok(sync.includes("modalidad: s.modalidad ?? \"ruta\""), "rideToPayload incluye modalidad (default ruta)");
  ok(sync.includes("terreno: s.terreno ?? null"), "rideToPayload incluye terreno (null si no declarado)");
  ok(!sync.includes("track: s.track"), "el payload sigue SIN pista GPS");

  // Schema Prisma: campos nuevos + default + comentario de valores
  const schema = leer("prisma/schema.prisma");
  ok(schema.includes("modalidad    String   @default(\"ruta\")"), "schema Ride.modalidad con default 'ruta'");
  ok(schema.includes("terreno      String?"), "schema Ride.terreno opcional");

  // Migración: PURAMENTE ADITIVA (ADD COLUMN, sin DROP/UPDATE destructivo)
  const migs = readdirSync(join(RAIZ, "prisma/migrations")).filter((d) => d.includes("modalidad"));
  ok(migs.length === 1, "migración de modalidad existe");
  const sql = leer(`prisma/migrations/${migs[0]}/migration.sql`).toUpperCase();
  ok(sql.includes("ADD COLUMN \"MODALIDAD\" TEXT NOT NULL DEFAULT 'RUTA'"), "migración: ADD COLUMN modalidad con default");
  ok(sql.includes("ADD COLUMN \"TERRENO\" TEXT"), "migración: ADD COLUMN terreno nullable");
  ok(!sql.includes("DROP ") && !sql.includes("DELETE ") && !sql.includes("UPDATE "), "migración sin DROP/DELETE/UPDATE (no destructiva)");

  // API rides: POST sanea, PATCH solo reclasifica modalidad/terreno
  const api = leer("src/app/api/rides/route.ts");
  ok(api.includes("modalidad: modalidadDe(b.modalidad)"), "POST sanea modalidad");
  ok(api.includes("terreno: terrenoDe(b.terreno) ?? null"), "POST sanea terreno");
  ok(api.includes('if ("modalidad" in b)') && api.includes('if ("terreno" in b)'), "PATCH reclasifica solo modalidad/terreno");
  const patch = api.slice(api.indexOf("export async function PATCH"));
  ok(!patch.includes("distanceKm") && !patch.includes("gainM"), "PATCH nunca toca métricas ni datos de origen GPS");

  // cloudSync ServerRide ampliado
  const cs = leer("src/lib/cloudSync.ts");
  ok(cs.includes("modalidad?: string") && cs.includes("terreno?: string | null"), "ServerRide ampliado (servers viejos sin campos)");
}

// ---------- 5. UX: selección, badges, filtros ----------

console.log("\n[5] UX: RideView, HistoryTab, StatsTab, share, i18n");
{
  const rv = leer("src/components/RideView.tsx");
  ok(rv.includes("MODALIDADES.map") && rv.includes("TERRENOS.map"), "RideView: chips de modalidad y terreno antes de iniciar");
  ok(rv.includes("p.onModalidad") && rv.includes("p.onTerreno"), "RideView: selección por un toque vía callbacks");
  const eng = leer("src/hooks/useRideEngine.ts");
  ok(eng.includes("guardarModalidadActual"), "useRideEngine: recuerda la última modalidad usada");
  ok(eng.includes("modalidad,") && eng.includes("terreno,"), "useRideEngine: el summary lleva modalidad/terreno");
  const ht = leer("src/components/HistoryTab.tsx");
  ok(ht.includes("filtrarPorModalidad"), "HistoryTab: filtro por modalidad");
  ok(ht.includes("claveI18nModalidad(modalidadDe(r.modalidad))"), "HistoryTab: badge con modalidad (normalizada)");
  const st = leer("src/components/StatsTab.tsx");
  ok(st.includes("filtrarPorModalidad"), "StatsTab: estadísticas por modalidad");
  const pg = leer("src/app/page.tsx");
  ok(pg.includes("ride.setModalidad") && pg.includes("ride.setTerreno"), "page.tsx cablea la selección al motor");
  const sc = leer("src/app/compartir/ShareClient.tsx");
  ok(sc.includes("data.ride.modalidad"), "share público muestra la modalidad");
  for (const m of MODALIDADES) ok(t(claveI18nModalidad(m)).length > 0, `i18n modc.${m}`);
  for (const tr of TERRENOS) ok(t(`ter.${tr}`).length > 0, `i18n ter.${tr}`);
  ok(t("modc.todas").length > 0 && t("ter.sin").length > 0, "i18n modc.todas / ter.sin");
}

// ---------- resultado ----------

console.log(`\nFASE 3 · modalidades: ${pass} verificaciones OK\n`);
