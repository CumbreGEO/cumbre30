// ============================================================
// tests/reglas-parque-ride.test.ts — FASE 1 (2026-11-30)
// La evolución a ciclocomputador integral: las reglas Parquemet
// son un CONSUMIDOR (ReglasRideParque) del núcleo del motor, no
// parte de useRideEngine. Este ensayo verifica:
//   1. Arquitectura: useRideEngine y alertEngine ya no importan
//      el parque; LatLng vive en geo.ts; las reglas viven en
//      reglasRideParque.ts (pureza del núcleo de producto).
//   2. Escenario A — recorrido FUERA de Parquemet: geocerca,
//      fiscalización 30 y zonas NO se activan; el resumen queda
//      como siempre (null/0).
//   3. Escenario B — recorrido DENTRO de Parquemet: ingreso/salida
//      con histéresis, fiscalización 30 km/h (FSM + hápticos),
//      km del parque y resumen con maxInParkKmh/inParkKm.
//   4. Escenario E — compatibilidad: los contadores viajan en el
//      checkpoint con LAS MISMAS CLAVES de siempre y se restauran
//      (ride interrumpido retomado).
//   5. Pausa: con pausa manual nada se acumula ni avisa.
//   6. Caída GPS (FASE 2): la detección ya NO vive en el consumidor
//      parque — es general (seguridadRide) y confirma golpe +
//      inmovilidad FUERA del parque; el parque solo aporta sus
//      accesos como zonas de exclusión.
// Ejecutar:  npx tsx tests/reglas-parque-ride.test.ts
// ============================================================

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import {
  ReglasRideParque,
  type AlertasRide,
  type BitacoraKind,
  type CtxFixParque,
} from "../src/lib/reglasRideParque";
import { crearSeguridadRide, liberarSeguridadRide } from "../src/lib/seguridadRide";
import { pointInPolygon, distToPolygonM, haversineM } from "../src/lib/geo";
import { GATES, RISK_ZONES, PARK_POLYGON } from "../src/lib/park";
import type { FixBruto } from "../src/motor/tipos";
import type { ExtraCheckpoint } from "../src/hooks/useRideEngine";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (p: string) => readFileSync(join(RAIZ, p), "utf8");

let pass = 0;
function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  pass++;
  console.log(`  ✓ ${msg}`);
}

// ---------- dobles de prueba ----------

const alertasEv: Array<Record<string, unknown>> = [];
const alertas: AlertasRide = {
  speak: (key) => alertasEv.push({ tipo: "speak", key }),
  beepTriple: () => alertasEv.push({ tipo: "beepTriple" }),
  startCaution: () => alertasEv.push({ tipo: "startCaution" }),
  startOver: () => alertasEv.push({ tipo: "startOver" }),
  stopAll: () => alertasEv.push({ tipo: "stopAll" }),
  updateHaptics: (kmh, limite) => alertasEv.push({ tipo: "haptics", kmh, limite }),
};
const logs: Array<{ kind: BitacoraKind; text: string }> = [];

function nuevaReglas(): ReglasRideParque {
  alertasEv.length = 0;
  logs.length = 0;
  return new ReglasRideParque({
    log: (kind, text) => logs.push({ kind, text }),
    alertas,
  });
}

// ---------- fixes y contextos deterministas ----------

let reloj = 1_746_000_000_000; // epoch ms fijo (determinista)
function fix(lat: number, lon: number, kmh: number, accuracyM = 10): FixBruto {
  reloj += 1000;
  return {
    lat,
    lon,
    speedMps: kmh / 3.6,
    accuracyM,
    bearing: null,
    alt: 800,
    valt: null,
    t: reloj,
    fuente: "sim",
  };
}

function ctx(
  f: FixBruto,
  velKmh: number,
  opts: { previo?: FixBruto | null; dtSec?: number; pendientePct?: number; pausada?: boolean; corriendo?: boolean } = {}
): CtxFixParque {
  return {
    fix: f,
    previo: opts.previo ?? null,
    velKmh,
    dtSec: opts.dtSec ?? 1,
    pendientePct: opts.pendientePct ?? 0,
    pausada: opts.pausada ?? false,
    corriendo: opts.corriendo ?? !opts.pausada,
  };
}

// Puntos de prueba (calibrados contra PARK_POLYGON/GATES/RISK_ZONES reales)
const FUERA = { lat: -33.443, lon: -70.653 }; // Plaza de Armas, Santiago
const DENTRO = { lat: -33.415, lon: -70.616 }; // interior parque, sector PdV Norte

// ---------- 1. arquitectura ----------

console.log("\n[1] Arquitectura del desacople");
{
  const hook = leer("src/hooks/useRideEngine.ts");
  for (const prohibido of ["@/lib/park", "@/lib/horario", "@/lib/reglasParque", "@/lib/bajadas30", "@/lib/fallDetect", "@/lib/sectoresEmergencia"]) {
    ok(!hook.includes(prohibido), `useRideEngine ya no importa ${prohibido}`);
  }
  ok(hook.includes("registrarConsumidor"), "useRideEngine expone registrarConsumidor (consumidores especializados)");
  const alr = leer("src/lib/alertEngine.ts");
  ok(!alr.includes('"./park"') && !alr.includes("@/lib/park"), "alertEngine ya no importa el parque");
  ok(alr.includes("updateHaptics(kmh: number | null, limiteKmh: number)"), "updateHaptics recibe el límite del consumidor");
  const geo = leer("src/lib/geo.ts");
  ok(geo.includes("export type LatLng"), "LatLng vive en geo.ts (núcleo geométrico)");
  ok(!geo.includes('from "./park"'), "geo.ts ya no depende de park.ts");
  const park = leer("src/lib/park.ts");
  ok(park.includes("export type { LatLng }"), "park.ts re-exporta LatLng por compatibilidad");
  const reglas = leer("src/lib/reglasRideParque.ts");
  ok(reglas.includes("PARK_POLYGON") && reglas.includes("LIMIT_KMH"), "las reglas del parque viven en reglasRideParque.ts");
  const motor = leer("src/motor/nucleo.ts");
  ok(!motor.includes("@/lib/park"), "el núcleo del motor sigue sin conocer el parque");
}

// ---------- 1b. arquitectura FASE 2: caída general, zonas inyectadas ----------

console.log("\n[1b] Arquitectura FASE 2 — seguridad general (caídas fuera del parque)");
{
  const reglas = leer("src/lib/reglasRideParque.ts");
  ok(!reglas.includes("fallDetect") && !reglas.includes("FallDetector"), "reglasRideParque ya NO contiene detección de caída");
  const fall = leer("src/lib/fallDetect.ts");
  ok(!fall.includes('from "./park"') && !fall.includes("@/lib/park"), "fallDetect ya no importa el parque (zonas de exclusión inyectables)");
  ok(fall.includes("setZonasExclusion"), "fallDetect expone setZonasExclusion");
  const seg = leer("src/lib/seguridadRide.ts");
  ok(!seg.includes("@/lib/park") && !seg.includes('from "./park"'), "seguridadRide no conoce el parque");
  const hookParque = leer("src/hooks/useReglasParque.ts");
  ok(hookParque.includes("registrarZonasExclusionSeguridad"), "useReglasParque registra sus accesos como zonas de exclusión");
  const hookSeg = leer("src/hooks/useSeguridadRide.ts");
  ok(hookSeg.includes("registrarConsumidor"), "useSeguridadRide se registra como consumidor del motor");
  const page = leer("src/app/page.tsx");
  ok(page.includes("useSeguridadRide(ride)"), "page.tsx registra la seguridad GENERAL (siempre activa)");
  const nav = leer("src/hooks/useNavEngine.ts");
  ok(!nav.includes("DEFAULT_ORIGIN"), "useNavEngine ya no tiene origen provisional del parque");
  ok(!nav.includes("GATES"), "useNavEngine ya no importa GATES del parque");
}

// ---------- 2. Escenario A: recorrido FUERA de Parquemet ----------

console.log("\n[2] Escenario A — recorrido fuera de Parquemet");
{
  ok(!pointInPolygon(FUERA, PARK_POLYGON), "punto fuera queda fuera de la geocerca");
  const r = nuevaReglas();
  let previo: FixBruto | null = null;
  for (const vel of [22, 32, 25]) {
    const f = fix(FUERA.lat, FUERA.lon, vel);
    r.alFix(ctx(f, vel, { previo }));
    previo = f;
  }
  ok(!r.dentro, "nunca se marca dentro del parque");
  ok(r.estadoVel === "ok", "la fiscalización 30 km/h NO se activa fuera (vel 32 → ok)");
  const resumen = r.resumenParque();
  assert.deepEqual(
    resumen,
    { maxInParkKmh: null, inParkKm: 0, overLimitSec: 0 },
    "resumen sin parque: maxInParkKmh null, inParkKm 0, overLimitSec 0"
  );
  pass++;
  console.log("  ✓ resumen sin parque: maxInParkKmh null, inParkKm 0, overLimitSec 0");
  const speaks = alertasEv.filter((e) => e.tipo === "speak" || e.tipo === "startOver" || e.tipo === "beepTriple");
  ok(speaks.length === 0, "cero avisos de voz/zonas/accesos fuera del parque");
  ok(logs.length === 0, "cero entradas de bitácora del parque fuera del parque");
  const haptics = alertasEv.filter((e) => e.tipo === "haptics");
  ok(haptics.length === 3 && haptics.every((h) => h.kmh === null), "hápticos en silencio fuera del parque (null)");
}

// ---------- 3. Escenario B: recorrido DENTRO de Parquemet ----------

console.log("\n[3] Escenario B — recorrido dentro de Parquemet");
{
  // autovalidación de las coordenadas del ensayo
  const dFront = distToPolygonM(DENTRO, PARK_POLYGON);
  ok(pointInPolygon(DENTRO, PARK_POLYGON) && dFront > 18, "punto dentro con profundidad > histéresis de 18 m");
  ok(GATES.every((g) => haversineM(DENTRO, g.position) > 90), "punto dentro lejos de los accesos (> 90 m)");
  ok(RISK_ZONES.every((z) => haversineM(DENTRO, z.position) > z.radiusM + 120), "punto dentro lejos de las zonas de riesgo");

  const r = nuevaReglas();
  // ingreso al parque a 20 km/h
  const f1 = fix(DENTRO.lat, DENTRO.lon, 20);
  r.alFix(ctx(f1, 20));
  ok(r.dentro, "ingreso detectado (geocerca)");
  ok(logs.some((l) => l.kind === "info"), "bitácora: entrada de ingreso al parque");
  ok(alertasEv.some((e) => e.tipo === "speak" && e.key === "park-in"), "voz de ingreso al parque");

  // 55 m más al norte, a 31 km/h → exceso
  const f2 = fix(DENTRO.lat + 0.0005, DENTRO.lon, 31);
  r.alFix(ctx(f2, 31, { previo: f1 }));
  ok(r.estadoVel === "over", "FSM: 31 km/h dentro → over");
  ok(alertasEv.some((e) => e.tipo === "startOver"), "alarma de exceso activada");
  ok(r.overLimitSec >= 1, "segundos sobre el límite se acumulan");
  ok((r.maxEnParque ?? 0) >= 31, "velocidad máxima en el parque registrada");
  const h = alertasEv.filter((e) => e.tipo === "haptics").at(-1) as { kmh: number | null; limite: number } | undefined;
  ok(h?.kmh === 31 && h?.limite === 30, "hápticos progresivos con el límite del consumidor (30)");

  // 27 km/h → caution
  const f3 = fix(DENTRO.lat + 0.0005, DENTRO.lon + 0.0003, 27);
  r.alFix(ctx(f3, 27, { previo: f2 }));
  ok(r.estadoVel === "caution", "FSM: 27 km/h dentro → caution");
  ok(alertasEv.some((e) => e.tipo === "startCaution"), "pitido de precaución activado");

  // 15 km/h → ok
  const f4 = fix(DENTRO.lat + 0.0005, DENTRO.lon + 0.0006, 15);
  r.alFix(ctx(f4, 15, { previo: f3 }));
  ok(r.estadoVel === "ok", "FSM: 15 km/h dentro → ok");
  ok(alertasEv.some((e) => e.tipo === "stopAll"), "alarmas detenidas al volver a ok");

  // km del parque: ~55 + ~28 m válidos con velocidad > 2.5
  const resumen = r.resumenParque();
  ok(resumen.inParkKm > 0 && resumen.inParkKm < 0.2, `km del parque acumulados (${resumen.inParkKm} km)`);
  ok(resumen.maxInParkKmh !== null && resumen.maxInParkKmh >= 31, "resumen: maxInParkKmh del ride en parque");
  ok(resumen.overLimitSec >= 1, "resumen: overLimitSec del ride en parque");
}

// ---------- 4. Escenario E: checkpoint con claves de siempre ----------

console.log("\n[4] Escenario E — checkpoint compatible y restauración");
{
  const r = nuevaReglas();
  const f1 = fix(DENTRO.lat, DENTRO.lon, 20);
  r.alFix(ctx(f1, 20));
  const f2 = fix(DENTRO.lat + 0.0005, DENTRO.lon, 32);
  r.alFix(ctx(f2, 32, { previo: f1 }));
  const extras = r.extrasCheckpoint();
  for (const clave of ["overSec", "maxInParkKmh", "parkDistanceM", "limiteEstado", "dentro"]) {
    ok(clave in extras, `checkpoint conserva la clave histórica «${clave}»`);
  }
  // ride "interrumpido": nueva instancia restaura desde el checkpoint
  const r2 = nuevaReglas();
  r2.retomarDe(extras);
  ok(r2.dentro === true, "restauración: dentro del parque");
  ok(r2.estadoVel === "over", "restauración: estado de fiscalización");
  ok(r2.overLimitSec === (extras.overSec as number), "restauración: overSec");
  ok(r2.maxEnParque === extras.maxInParkKmh, "restauración: maxInParkKmh");
  assert.deepEqual(r2.resumenParque(), r.resumenParque(), "resumen idéntico tras restaurar");
  pass++;
  console.log("  ✓ resumen idéntico tras restaurar");
  // y los extras genéricos del hook (vehículo) conviven sin chocar
  const combinado: ExtraCheckpoint = { vehSec: 3.5, vehStreakMax: 2, ...extras };
  ok(combinado.vehSec === 3.5 && combinado.dentro === true, "extras del hook + del consumidor conviven en el checkpoint");
}

// ---------- 5. pausa manual: nada se acumula ni avisa ----------

console.log("\n[5] Pausa manual");
{
  const r = nuevaReglas();
  const f1 = fix(DENTRO.lat, DENTRO.lon, 20);
  r.alFix(ctx(f1, 20));
  const antes = r.resumenParque();
  r.alPausar();
  ok(r.estadoVel === "ok", "alPausar apaga la fiscalización");
  const f2 = fix(DENTRO.lat + 0.0005, DENTRO.lon, 40, 8);
  r.alFix(ctx(f2, 40, { previo: f1, pausada: true, corriendo: false }));
  ok(r.estadoVel === "ok" && r.overLimitSec === antes.overLimitSec, "fix en pausa: ni fiscalización ni sobre-límite");
  ok(r.resumenParque().inParkKm === antes.inParkKm, "fix en pausa: los km del parque no avanzan");
  const f3 = fix(DENTRO.lat + 0.0005, DENTRO.lon, 40, 8);
  r.alFix(ctx(f3, 40, { previo: f2 }));
  ok(r.estadoVel === "over", "reanudado: la fiscalización vuelve a operar");
}

// ---------- 6. caída GPS: GENERAL desde FASE 2 ----------

console.log("\n[6] Detección de caída general (seguridadRide, fuera del parque)");
{
  let caidaOk = false;
  // El consumidor parque ya no detecta: ni importa fallDetect (ver [1b]).
  // La seguridad GENERAL confirma golpe + inmovilidad en la calle.
  const seg = crearSeguridadRide({ alCaida: () => { caidaOk = true; } });
  let previo: FixBruto | null = null;
  // rodando a 20 km/h (ventana de golpe) en Plaza de Armas
  for (let i = 0; i < 8; i++) {
    const f = fix(FUERA.lat + i * 0.0002, FUERA.lon, 20);
    seg.alFix({ fix: f, previo, velKmh: 20, dtSec: 1, pendientePct: 0, pausada: false, corriendo: true });
    previo = f;
  }
  // golpe: cae a 2 km/h
  const fGolpe = fix(FUERA.lat + 8 * 0.0002, FUERA.lon, 2);
  seg.alFix({ fix: fGolpe, previo, velKmh: 2, dtSec: 1, pendientePct: 0, pausada: false, corriendo: true });
  previo = fGolpe;
  // inmovilidad ~18 s a 1 km/h en el mismo punto
  let confirmada = false;
  for (let i = 0; i < 22 && !confirmada; i++) {
    const f = fix(FUERA.lat + 8 * 0.0002, FUERA.lon, 1);
    seg.alFix({ fix: f, previo, velKmh: 1, dtSec: 1, pendientePct: 0, pausada: false, corriendo: true });
    previo = f;
    confirmada = caidaOk;
  }
  ok(confirmada, "caída confirmada FUERA del parque: golpe (20→2 km/h) + inmovilidad 18 s");
  // el checkpoint del consumidor de seguridad viaja con su clave propia
  const ex = seg.extrasCheckpoint();
  ok(typeof ex.caidaUltTs === "number" && ex.caidaUltTs > 0, "extrasCheckpoint expone caidaUltTs (cooldown sobrevive al retomar)");
  // pausa manual: reinicia el análisis sin trigger
  seg.alPausar();
  liberarSeguridadRide(seg);
}

// ---------- resultado ----------

console.log(`\nFASE 1 · reglas-parque-ride: ${pass} verificaciones OK\n`);
