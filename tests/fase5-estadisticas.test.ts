// ============================================================
// tests/fase5-estadisticas.test.ts — FASE 5 (2026-11-30)
// Rendimiento y estadísticas: comparativas, récords, frecuencia.
//   1. compararRides: deltas campo a campo, comparabilidad honesta
//      (misma ruta / distancia ±12% / modalidad) y metrics solo si
//      AMBOS rides la tienen.
//   2. evolucionPorRuta: misma ruta ≥2 veces → primera vs última.
//   3. compararPeriodos: ventana móvil 30d vs 30d previos (ahora
//      inyectable para determinismo).
//   4. frecuenciaSemanal: semanas naturales lunes-domingo.
//   5. recordsDe/recordsLista: máximos del historial (con y sin
//      métricas derivadas; los históricos siguen contando).
//   6. Cableado textual: StatsTab consume los módulos puros; el
//      perfil de 6 ejes queda intacto (sin recalcular histórico).
// Ejecutar:  npx tsx tests/fase5-estadisticas.test.ts
// ============================================================

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import {
  compararRides,
  evolucionPorRuta,
  compararPeriodos,
  frecuenciaSemanal,
} from "../src/lib/comparativas";
import { recordsDe, recordsLista } from "../src/lib/records";
import type { RideSummary } from "../src/lib/history";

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

// ---------- rides sintéticos ----------

let n = 0;
function ride(p: Partial<RideSummary> = {}): RideSummary {
  n += 1;
  return {
    id: `r${n}`,
    dateISO: p.dateISO ?? "2026-11-20T10:00:00.000Z",
    source: "gps",
    distanceKm: p.distanceKm ?? 20,
    maxKmh: p.maxKmh ?? 40,
    maxInParkKmh: null,
    inParkKm: 0,
    avgKmh: p.avgKmh ?? 22,
    elapsedSec: p.elapsedSec ?? 3600,
    gainM: p.gainM ?? 300,
    overLimitSec: 0,
    ...p,
  } as RideSummary;
}

// ---------- 1. compararRides ----------

console.log("\n[1] compararRides: deltas y comparabilidad honesta");
{
  const a = ride({ dateISO: "2026-11-20T10:00:00.000Z", distanceKm: 22, avgKmh: 24, elapsedSec: 3300, gainM: 350, maxKmh: 45 });
  const b = ride({ dateISO: "2026-11-10T10:00:00.000Z", distanceKm: 20, avgKmh: 20, elapsedSec: 3600, gainM: 300, maxKmh: 40 });
  const c = compararRides(a, b);
  ok(c.comparable, "distancia ±10% → comparable");
  ok(Math.abs(c.campos.distanciaKm.delta - 2) < 1e-9, `delta distancia ${c.campos.distanciaKm.delta}`);
  ok(Math.abs(c.campos.velocidadAvg.pct! - 20) < 1e-9, `velocidad +20% (${c.campos.velocidadAvg.pct})`);
  ok(Math.abs(c.campos.tiempoSec.delta - -300) < 1e-9, "tiempo −300 s");
  ok(c.campos.tiempoMovimientoSec === undefined, "sin metrics en ambos → no compara movingSec");

  // misma ruta fuerza comparabilidad aunque la distancia difiera
  const r1 = ride({ distanceKm: 30, routeRef: { id: "ruta-x", serverId: null, nombre: "Circuito Sur", origen: "local" } });
  const r2 = ride({ distanceKm: 12, routeRef: { id: "ruta-x", serverId: null, nombre: "Circuito Sur", origen: "local" } });
  const cm = compararRides(r1, r2);
  ok(cm.comparable && cm.mismaRuta === "ruta-x", "misma routeRef → comparable aunque la distancia cambie");

  // recorridos distintos + modalidades distintas → NO comparable
  const u1 = ride({ distanceKm: 5, modalidad: "urbano" });
  const u2 = ride({ distanceKm: 60, modalidad: "mtb" });
  const cn = compararRides(u1, u2);
  ok(!cn.comparable && cn.motivo === "distanciaDistinta", "distancias dispares → no comparable");
  const cm2 = compararRides(ride({ distanceKm: 20, modalidad: "urbano" }), ride({ distanceKm: 21, modalidad: "mtb" }));
  ok(!cm2.comparable && cm2.motivo === "modalidadDistinta", "misma distancia pero modalidad distinta → aviso");

  // movingSec solo si ambos tienen métricas
  const m1 = ride({ metrics: { movingSec: 3000 } as never });
  const m2 = ride({ metrics: { movingSec: 2800 } as never });
  const cv = compararRides(m1, m2);
  ok(cv.campos.tiempoMovimientoSec?.delta === 200, "con metrics en ambos: delta movingSec 200");
}

// ---------- 2. evolución por ruta ----------

console.log("\n[2] evolucionPorRuta: la misma ruta, dos fechas");
{
  const rides = [
    ride({ dateISO: "2026-10-01T10:00:00.000Z", avgKmh: 20, routeRef: { id: "x", serverId: null, nombre: "Circuito", origen: "local" } }),
    ride({ dateISO: "2026-10-15T10:00:00.000Z", avgKmh: 22, routeRef: { id: "x", serverId: null, nombre: "Circuito", origen: "local" } }),
    ride({ dateISO: "2026-11-05T10:00:00.000Z", avgKmh: 25, routeRef: { id: "x", serverId: null, nombre: "Circuito", origen: "local" } }),
    ride({ dateISO: "2026-11-06T10:00:00.000Z", avgKmh: 30 }), // sin ruta: no entra
    ride({ dateISO: "2026-11-07T10:00:00.000Z", source: "sim", avgKmh: 40, routeRef: { id: "x", serverId: null, nombre: "Circuito", origen: "local" } } as never), // demo: no entra
  ];
  const ev = evolucionPorRuta(rides);
  ok(ev.length === 1, "solo rutas con ≥2 rides gps");
  ok(ev[0].intentos === 3, "los demo no cuentan (3 gps con ruta)");
  ok(ev[0].velocidadPrimera === 20 && ev[0].velocidadUltima === 25, "primera 20 → última 25 km/h");
  ok(ev[0].mejoraPct === 25, "mejora +25%");
  ok(evolucionPorRuta([ride()]).length === 0, "sin repeticiones → vacío");
}

// ---------- 3. periodos móviles ----------

console.log("\n[3] compararPeriodos: 30 días vs 30 previos");
{
  const ahora = new Date("2026-11-30T12:00:00.000Z");
  const rides = [
    ride({ dateISO: "2026-11-20T10:00:00.000Z", distanceKm: 50 }),
    ride({ dateISO: "2026-11-25T10:00:00.000Z", distanceKm: 30 }),
    ride({ dateISO: "2026-10-20T10:00:00.000Z", distanceKm: 40 }), // periodo anterior
    ride({ dateISO: "2026-08-01T10:00:00.000Z", distanceKm: 999 }), // fuera de ambas ventanas
  ];
  const cp = compararPeriodos(rides, 30, ahora);
  ok(Math.abs(cp.actual.km - 80) < 1e-9, `actual 80 km (${cp.actual.km})`);
  ok(cp.actual.viajes === 2, "2 viajes actuales");
  ok(Math.abs(cp.anterior.km - 40) < 1e-9, `anterior 40 km (${cp.anterior.km})`);
  ok(Math.abs(cp.kmPct! - 100) < 1e-9, `km +100% (${cp.kmPct})`);
  const vacio = compararPeriodos([ride({ dateISO: "2026-11-20T10:00:00.000Z" })], 30, ahora);
  ok(vacio.kmPct === null && vacio.anterior.km === 0, "sin periodo anterior → kmPct null (sin engaño)");
}

// ---------- 4. frecuencia semanal ----------

console.log("\n[4] frecuenciaSemanal: semanas naturales lunes-domingo");
{
  // 2026-11-30 es lunes. Semana actual: 30/11; anterior: 23-29/11.
  const ahora = new Date("2026-11-30T12:00:00.000Z");
  const rides = [
    ride({ dateISO: "2026-11-24T10:00:00.000Z", distanceKm: 10 }), // martes semana anterior
    ride({ dateISO: "2026-11-26T10:00:00.000Z", distanceKm: 15 }), // jueves semana anterior
    ride({ dateISO: "2026-11-30T10:00:00.000Z", distanceKm: 20 }), // lunes semana actual
    ride({ dateISO: "2026-11-10T10:00:00.000Z", distanceKm: 5 }), // hace 3 semanas: fuera (2 semanas pedidas)
  ];
  const f = frecuenciaSemanal(rides, 2, ahora);
  ok(f.length === 2, "2 semanas pedidas → 2 filas");
  ok(f[0].viajes === 2 && Math.abs(f[0].km - 25) < 1e-9, "semana anterior: 2 viajes, 25 km");
  ok(f[1].viajes === 1 && Math.abs(f[1].km - 20) < 1e-9, "semana actual: 1 viaje, 20 km");
  ok(f[1].inicioISO === "2026-11-30", "inicioISO lunes de la semana actual (30/11)");
}

// ---------- 5. récords personales ----------

console.log("\n[5] recordsDe: máximos del historial");
{
  const rides = [
    ride({ id: "corto", distanceKm: 15, elapsedSec: 2400, gainM: 120 }),
    ride({ id: "largo", dateISO: "2026-10-10T10:00:00.000Z", distanceKm: 120, elapsedSec: 18000, gainM: 1500 }),
    ride({ id: "conMetrics", metrics: { flatAvgKmh: 31.5, flatKm: 40, vamMh: 950 } as never }),
  ];
  const r = recordsDe(rides);
  ok(r.distancia?.valor === 120 && r.distancia?.rideId === "largo", "mayor distancia 120 km (largo)");
  ok(r.desnivel?.valor === 1500, "mayor desnivel 1500 m");
  ok(r.duracion?.valor === 18000, "mayor duración 5 h");
  ok(r.velLlano?.valor === 31.5, "mejor media en llano 31.5 km/h (con métricas)");
  ok(r.vam?.valor === 950, "mejor VAM 950 m/h");
  ok(recordsLista(r).length === 5, "5 récords activos");

  // históricos sin métricas: no generan récords de métricas derivadas
  const historicos = [ride({ id: "viejo", distanceKm: 10 })];
  const rv = recordsDe(historicos);
  ok(rv.distancia?.valor === 10 && rv.velLlano === null && rv.vam === null, "históricos: distancia sí, métricas derivadas null (sin inventar)");

  ok(recordsDe([]).distancia === null, "historial vacío → todos null");
}

// ---------- 6. cableado textual ----------

console.log("\n[6] Cable: StatsTab consume los módulos; perfil intacto");
{
  const st = leer("src/components/StatsTab.tsx");
  ok(st.includes("compararPeriodos") && st.includes("recordsDe") && st.includes("evolucionPorRuta") && st.includes("frecuenciaSemanal"), "StatsTab usa los 4 módulos puros nuevos");
  ok(st.includes("filtrarPorModalidad"), "las estadísticas siguen filtrables por modalidad (FASE 3)");
  const perfil = leer("src/lib/profileServer.ts");
  ok(perfil.includes("recalcularPerfil"), "perfil de 6 ejes server intacto (sin recálculo histórico nuevo)");
  const i18n = leer("src/lib/i18n.ts");
  for (const k of ["cmp.mesVsAnterior", "cmp.tusRutas", "cmp.frecuencia", "rec.titulo", "rec.velLlano", "rec.vam"]) {
    ok(i18n.includes(`"${k}"`), `i18n ${k}`);
  }
  const comp = leer("src/lib/comparativas.ts");
  ok(!comp.includes("@/lib/park"), "comparativas sin dependencia del parque");
  const rec = leer("src/lib/records.ts");
  ok(!rec.includes("@/lib/park"), "records sin dependencia del parque");
}

// ---------- resultado ----------

console.log(`\nFASE 5 · estadisticas: ${pass} verificaciones OK\n`);
