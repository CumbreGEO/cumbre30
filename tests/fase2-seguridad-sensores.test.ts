// ============================================================
// tests/fase2-seguridad-sensores.test.ts — FASE 2 (2026-11-30)
// Consolidación del ciclocomputador: seguridad general y sensores.
//   1. FallDetector standalone: golpe + inmovilidad, cancelaciones
//      (pedaleo / desplazamiento), zonas de exclusión inyectables,
//      cooldown y restauración desde checkpoint.
//   2. SeguridadRide (consumidor general): no alimenta en pausa,
//      el cooldown viaja en extrasCheckpoint y se restaura con
//      alRetomar; las zonas de la sesión se heredan.
//   3. Sensores: parseHrm (rango/uint16) y pasoCsc puro (velocidad
//      de rueda, cadencia de biela, overflows uint32/uint16,
//      validación de rangos, reset por conexión).
//   4. rideMetrics: llano (flatAvg/peak15s), subida (climb/VAM/watts
//      estimados), paradas y rides sin track aprovechable.
//   5. Modo libre: navegación sin coordenadas del parque; claves
//      i18n nuevas presentes.
// Ejecutar:  npx tsx tests/fase2-seguridad-sensores.test.ts
// ============================================================

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { FallDetector, type ZonaExclusion } from "../src/lib/fallDetect";
import {
  SeguridadRide,
  crearSeguridadRide,
  liberarSeguridadRide,
  registrarZonasExclusionSeguridad,
} from "../src/lib/seguridadRide";
import { parseHrm, pasoCsc, resetEstadoCsc, estadoCscVacio, type EstadoCsc } from "../src/lib/sensors";
import { computeRideMetrics } from "../src/lib/rideMetrics";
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

// ---------- reloj y fixes deterministas ----------

let reloj = 1_746_000_000_000;
function avanza(ms: number): number {
  reloj += ms;
  return reloj;
}

const CALLE = { lat: -33.443, lon: -70.653 }; // Plaza de Armas (fuera del parque)

// Secuencia estándar de caída: 8 s rodando a 20 km/h, golpe a 2 km/h,
// y ~22 s a 1 km/h en el mismo punto. Devuelve true si disparó.
function secuenciaCaída(alimenta: (lat: number, lon: number, kmh: number, t: number) => boolean): boolean {
  let lat = CALLE.lat;
  for (let i = 0; i < 8; i++) {
    if (alimenta(lat, CALLE.lon, 20, avanza(1000))) return true;
    lat += 0.0002; // ~22 m por segundo rodando
  }
  if (alimenta(lat, CALLE.lon, 2, avanza(1000))) return true;
  for (let i = 0; i < 22; i++) {
    if (alimenta(lat, CALLE.lon, 1, avanza(1000))) return true;
  }
  return false;
}

// ---------- 1. FallDetector standalone ----------

console.log("\n[1] FallDetector standalone (FASE 2: universal)");
{
  const d = new FallDetector();
  ok(d.ultimoTrigger() === null, "detector nuevo: ultimoTrigger null");
  const disparo = secuenciaCaída((lat, lon, kmh, t) => d.update({ lat, lon, speedKmh: kmh, t }));
  ok(disparo, "golpe (20→2 km/h) + inmovilidad 18 s → confirma caída");
  ok(typeof d.ultimoTrigger() === "number", "ultimoTrigger queda marcado tras el trigger");
  ok(d.status() === "idle", "status vuelve a idle tras confirmar");

  // Cooldown: una segunda secuencia completa dentro de los 3 min NO dispara
  reloj += 30_000; // 30 s después del primer trigger
  const d2 = new FallDetector();
  ok(secuenciaCaída((lat, lon, kmh, t) => d2.update({ lat, lon, speedKmh: kmh, t })), "detector fresco dispara (control)");
  reloj += 30_000;
  ok(!secuenciaCaída((lat, lon, kmh, t) => d2.update({ lat, lon, speedKmh: kmh, t })), "cooldown 3 min: la segunda secuencia del MISMO detector no dispara");

  // Cancelación por pedaleo: tras el golpe vuelve a 10 km/h
  {
    const d3 = new FallDetector();
    let lat = CALLE.lat;
    for (let i = 0; i < 8; i++) d3.update({ lat: (lat += 0.0002), lon: CALLE.lon, speedKmh: 20, t: avanza(1000) });
    d3.update({ lat, lon: CALLE.lon, speedKmh: 2, t: avanza(1000) });
    let disparoPost = false;
    for (let i = 0; i < 22; i++) {
      const v = i < 3 ? 10 : 1; // se levanta y vuelve a rodar
      disparoPost = d3.update({ lat, lon: CALLE.lon, speedKmh: v, t: avanza(1000) }) || disparoPost;
    }
    ok(!disparoPost, "cancelación: si vuelve a pedalear (>6 km/h) tras el golpe, no dispara");
  }

  // Cancelación por desplazamiento: golpe + se mueve a pie > 20 m
  {
    const d4 = new FallDetector();
    let lat = CALLE.lat;
    for (let i = 0; i < 8; i++) d4.update({ lat: (lat += 0.0002), lon: CALLE.lon, speedKmh: 20, t: avanza(1000) });
    d4.update({ lat, lon: CALLE.lon, speedKmh: 2, t: avanza(1000) });
    let disparoPost = false;
    for (let i = 0; i < 25; i++) {
      lat += 0.0003; // camina ~33 m por muestra (>20 m totales)
      disparoPost = d4.update({ lat, lon: CALLE.lon, speedKmh: 1.5, t: avanza(1000) }) || disparoPost;
    }
    ok(!disparoPost, "cancelación: si se desplaza a pie > 20 m, no dispara");
  }

  // Zona de exclusión inyectada: la MISMA secuencia dentro de la zona no dispara
  {
    const zona: ZonaExclusion[] = [{ lat: CALLE.lat, lon: CALLE.lon, radioM: 200 }];
    const d5 = new FallDetector(zona);
    ok(!secuenciaCaída((lat, lon, kmh, t) => d5.update({ lat, lon, speedKmh: kmh, t })), "zona de exclusión (radio 200 m): no dispara dentro");
    const d6 = new FallDetector(zona);
    ok(
      secuenciaCaída((lat, lon, kmh, t) => d6.update({ lat: lat + 0.004, lon, speedKmh: kmh, t })),
      "la misma secuencia a >400 m de la zona SÍ dispara"
    );
    // setZonasExclusion en caliente
    d6.setZonasExclusion([{ lat: CALLE.lat + 0.004, lon: CALLE.lon, radioM: 200 }]);
    const d7 = new FallDetector([]);
    void d7;
    ok(!d6.update({ lat: CALLE.lat + 0.004, lon: CALLE.lon, speedKmh: 2, t: avanza(1000) }), "setZonasExclusion en caliente actualiza la exclusión");
  }

  // Restauración del cooldown desde checkpoint
  {
    const marca = reloj;
    const d8 = new FallDetector();
    d8.restaurarCooldown(marca);
    ok(d8.ultimoTrigger() === marca, "restaurarCooldown marca el último trigger del checkpoint");
    reloj = marca + 60_000; // 60 s después: todavía en cooldown
    ok(!secuenciaCaída((lat, lon, kmh, t) => d8.update({ lat, lon, speedKmh: kmh, t })), "cooldown restaurado: no re-dispara apenas retoma el ride");
  }

  // reset: limpia ventana pero NO el cooldown
  {
    const d9 = new FallDetector();
    ok(secuenciaCaída((lat, lon, kmh, t) => d9.update({ lat, lon, speedKmh: kmh, t })), "control: dispara una vez");
    const marca = d9.ultimoTrigger();
    d9.reset();
    ok(d9.ultimoTrigger() === marca, "reset NO limpia el cooldown (diseño conservador)");
  }
}

// ---------- 2. SeguridadRide (consumidor general) ----------

console.log("\n[2] SeguridadRide: consumidor general con checkpoint");
{
  registrarZonasExclusionSeguridad([]); // sesión limpia para esta prueba
  let instancia: SeguridadRide | null = null;

  let dA = 0;
  instancia = crearSeguridadRide({ alCaida: () => { dA++; } });
  secuenciaCaída((lat, lon, kmh, t) => { instancia!.alFix({ fix: fixDe(lat, lon, kmh, t), previo: null, velKmh: kmh, dtSec: 1, pendientePct: 0, pausada: false, corriendo: true }); return dA > 0; });
  ok(dA === 1, "secuencia completa vía consumidor → dispara exactamente una vez");
  const ex = instancia.extrasCheckpoint();
  ok(typeof ex.caidaUltTs === "number" && (ex.caidaUltTs as number) > 0, "extrasCheckpoint expone caidaUltTs del trigger");
  liberarSeguridadRide(instancia);

  // Pausa manual: no alimenta el detector
  let dB = 0;
  instancia = crearSeguridadRide({ alCaida: () => { dB++; } });
  secuenciaCaída((lat, lon, kmh, t) => { instancia!.alFix({ fix: fixDe(lat, lon, kmh, t), previo: null, velKmh: kmh, dtSec: 1, pendientePct: 0, pausada: true, corriendo: false }); return dB > 0; });
  ok(dB === 0, "pausa manual: la misma secuencia no dispara");
  liberarSeguridadRide(instancia);

  // alRetomar restaura el cooldown de una instancia nueva
  let dC = 0;
  const marcaRetomar = reloj;
  instancia = crearSeguridadRide({ alCaida: () => { dC++; } });
  instancia.alRetomar({ caidaUltTs: marcaRetomar });
  secuenciaCaída((lat, lon, kmh, t) => { instancia!.alFix({ fix: fixDe(lat, lon, kmh, t), previo: null, velKmh: kmh, dtSec: 1, pendientePct: 0, pausada: false, corriendo: true }); return dC > 0; });
  ok(dC === 0, "alRetomar(caidaUltTs): el cooldown restaurado suprime el re-disparo");
  ok(instancia.extrasCheckpoint().caidaUltTs === marcaRetomar, "el restaurado viaja de nuevo al checkpoint");
  liberarSeguridadRide(instancia);
  instancia = null;

  // Zonas de la sesión: las instancias nuevas las heredan
  registrarZonasExclusionSeguridad([{ lat: CALLE.lat, lon: CALLE.lon, radioM: 200 }]);
  let dD = 0;
  const seg4 = crearSeguridadRide({ alCaida: () => { dD++; } });
  seg4.alFix({ fix: fixDe(CALLE.lat, CALLE.lon, 2, avanza(1000)), previo: null, velKmh: 2, dtSec: 1, pendientePct: 0, pausada: false, corriendo: true });
  ok(dD === 0, "zona de sesión registrada: instancia nueva hereda la exclusión");
  liberarSeguridadRide(seg4);
  registrarZonasExclusionSeguridad([]); // dejar limpia la sesión
}

function fixDe(lat: number, lon: number, kmh: number, t: number): { lat: number; lon: number; speedMps: number; accuracyM: number; bearing: null; alt: number; valt: null; t: number; fuente: "sim" } {
  return { lat, lon, speedMps: kmh / 3.6, accuracyM: 10, bearing: null, alt: 800, valt: null, t, fuente: "sim" };
}

// ---------- 3. Sensores: parsers puros ----------

console.log("\n[3] Sensores: parseHrm y pasoCsc (rueda + biela)");

function dvDe(bytes: number[]): DataView {
  const buf = new ArrayBuffer(bytes.length);
  const v = new DataView(buf);
  bytes.forEach((b, i) => v.setUint8(i, b));
  return v;
}
/** Trama CSC Measurement según flags: rueda (uint32 revs + uint16 t) y/o biela (uint16 revs + uint16 t). */
function tramaCsc(rueda?: { revs: number; time: number }, biela?: { revs: number; time: number }): DataView {
  const bytes: number[] = [(rueda ? 1 : 0) | (biela ? 2 : 0)];
  const tmp = new ArrayBuffer(8);
  const t16 = new DataView(tmp);
  if (rueda) {
    t16.setUint32(0, rueda.revs, true);
    for (let i = 0; i < 4; i++) bytes.push(t16.getUint8(i));
    t16.setUint16(0, rueda.time, true);
    bytes.push(t16.getUint8(0), t16.getUint8(1));
  }
  if (biela) {
    t16.setUint16(0, biela.revs, true);
    bytes.push(t16.getUint8(0), t16.getUint8(1));
    t16.setUint16(0, biela.time, true);
    bytes.push(t16.getUint8(0), t16.getUint8(1));
  }
  return dvDe(bytes);
}

{
  // parseHrm
  ok(parseHrm(dvDe([0b00000000, 72])) === 72, "parseHrm: bpm uint8 válido (72)");
  const dv16 = dvDe([0b00000001, 150, 0]); // flags bit0: uint16 LE
  ok(parseHrm(dv16) === 150, "parseHrm: bpm uint16 válido (150)");
  ok(parseHrm(dvDe([0, 0])) === null, "parseHrm: bpm 0 inválido → null");
  ok(parseHrm(dvDe([0, 255])) === 255, "parseHrm: bpm 255 válido (<260)");
  ok(parseHrm(dvDe([1, 44, 1])) === null, "parseHrm: uint16 300 (>260) → null");

  // pasoCsc: rueda a ~30 km/h (4 revs de 2.105 m en 1 s = 1024 ticks)
  const CIRC = 2.105;
  let est: EstadoCsc = { ...estadoCscVacio };
  const p1 = pasoCsc(tramaCsc({ revs: 1000, time: 0 }), CIRC, est);
  ok(p1.kmh === null && p1.rpm === null, "primera trama CSC: solo referencia, sin kmh ni rpm");
  est = p1.estado;
  const p2 = pasoCsc(tramaCsc({ revs: 1004, time: 1024 }), CIRC, est);
  ok(p2.kmh !== null && Math.abs(p2.kmh - 30.31) < 0.2, `pasoCsc: 4 revs/s × 2.105 m → ${p2.kmh?.toFixed(1)} km/h (≈30.3)`);
  est = p2.estado;

  // Biela: 1 revolución en 512 ticks (0.5 s) → 120 rpm
  const p3 = pasoCsc(tramaCsc({ revs: 1008, time: 2048 }, { revs: 50, time: 0 }), CIRC, est);
  ok(p3.kmh !== null, "pasoCsc: la rueda sigue reportando velocidad junto a la biela");
  est = p3.estado;
  const p4 = pasoCsc(tramaCsc({ revs: 1012, time: 3072 }, { revs: 51, time: 512 }), CIRC, est);
  ok(p4.rpm !== null && Math.abs(p4.rpm - 120) < 1, `pasoCsc: biela 1 rev/0.5 s → ${p4.rpm?.toFixed(0)} rpm (≈120)`);
  ok(p4.rpm !== null && p4.rpm < 250, "pasoCsc: cadencia dentro del rango válido (<250)");

  // Overflow uint32 de revs de rueda (0xffffff00 → 0xffffff10: Δ+16)
  est = { ...estadoCscVacio };
  est = pasoCsc(tramaCsc({ revs: 0xffffff00, time: 0 }), CIRC, est).estado;
  const ov = pasoCsc(tramaCsc({ revs: 0xffffff10, time: 1024 }), CIRC, est);
  ok(ov.kmh !== null && Math.abs(ov.kmh - 16 * CIRC * 3.6) < 0.5, `pasoCsc: overflow uint32 revs (0xffffff00→0xffffff10) → ${ov.kmh?.toFixed(1)} km/h positivo`);
  // Un salto de revoluciones enorme tras el wrap se filtra como glitch
  est = { ...estadoCscVacio };
  est = pasoCsc(tramaCsc({ revs: 0xffffff00, time: 0 }), CIRC, est).estado;
  const ovGlitch = pasoCsc(tramaCsc({ revs: 0x00000010, time: 1024 }), CIRC, est);
  ok(ovGlitch.kmh === null, "pasoCsc: Δrevs gigante post-wrap (272 revs/s) → null (glitch ≥130 km/h)");

  // Overflow uint16 de tiempo de biela: prev t=0xfff0 (65520), next t=0x3F0 (1008)
  // → ΔT = 1008-65520+65536 = 1024 ticks (1 s) → 1 rev/s = 60 rpm
  est = { ...estadoCscVacio };
  est = pasoCsc(tramaCsc(undefined, { revs: 65000, time: 0xfff0 }), CIRC, est).estado;
  const ov2 = pasoCsc(tramaCsc(undefined, { revs: 65001, time: 0x03f0 }), CIRC, est);
  ok(ov2.rpm !== null && Math.abs(ov2.rpm - 60) < 2, `pasoCsc: overflow uint16 tiempo biela (0xfff0→0x3f0) → ${ov2.rpm?.toFixed(0)} rpm (≈60)`);

  // Validación de rangos
  est = { ...estadoCscVacio };
  est = pasoCsc(tramaCsc({ revs: 0, time: 0 }), CIRC, est).estado;
  const rapido = pasoCsc(tramaCsc({ revs: 1000, time: 1024 }), CIRC, est); // 2105 m/s ≈ 7578 km/h
  ok(rapido.kmh === null, "pasoCsc: velocidad ≥130 km/h → null (glitch)");
  est = { ...estadoCscVacio };
  est = pasoCsc(tramaCsc(undefined, { revs: 0, time: 0 }), CIRC, est).estado;
  const loco = pasoCsc(tramaCsc(undefined, { revs: 100, time: 16 }), CIRC, est); // 100 revs/16 ticks ≈ 38400 rpm
  ok(loco.rpm === null, "pasoCsc: cadencia ≥250 rpm → null (glitch)");

  // Trama solo-biela (sin bloque de rueda): sin estado previo → null; luego 1 rev/s
  est = pasoCsc(tramaCsc(undefined, { revs: 10, time: 100 }), CIRC, { ...estadoCscVacio }).estado;
  const soloBiela1 = pasoCsc(tramaCsc(undefined, { revs: 11, time: 1124 }), CIRC, est);
  ok(soloBiela1.kmh === null && soloBiela1.rpm !== null && Math.abs(soloBiela1.rpm - 60) < 2, `pasoCsc: trama solo-biela → kmh null, rpm ${soloBiela1.rpm?.toFixed(0)} (≈60)`);
  const corta = pasoCsc(dvDe([0x03, 5]), CIRC, { ...estadoCscVacio });
  ok(corta.kmh === null && corta.rpm === null, "pasoCsc: trama truncada → nulls sin crash");

  // resetEstadoCsc: nueva conexión no produce salto
  resetEstadoCsc();
  const post = pasoCsc(tramaCsc({ revs: 999999, time: 100 }), CIRC, { ...estadoCscVacio });
  ok(post.kmh === null && post.rpm === null, "estado fresco tras reset: primera trama del nuevo sensor no salta");
}

// ---------- 4. rideMetrics ----------

console.log("\n[4] rideMetrics: llano, subida, paradas");
{
  // Track llano: 100 pts, 5 s, 25 km/h hacia el norte
  const llano: [number, number, number, number][] = [];
  let t0 = 1_746_000_000; // TrackPt.tsSec es SEGUNDO (motor: fix.t/1000)
  let lat = -33.45;
  for (let i = 0; i < 100; i++) {
    llano.push([lat, -70.65, 800, t0 + i * 5]);
    lat += (25 / 3.6) * 5 / 111320; // ~34.7 m por paso
  }
  const m = computeRideMetrics(llano);
  ok(m !== null, "track llano aprovechable → métricas");
  if (m) {
    ok(Math.abs(m.flatAvgKmh! - 25) < 1, `flatAvgKmh ≈ 25 (${m.flatAvgKmh})`);
    ok(m.peak15sKmh !== null && Math.abs(m.peak15sKmh - 25) < 1.5, `peak15sKmh ≈ 25 (${m.peak15sKmh})`);
    ok(m.climbGainM === 0, "llano puro: climbGainM 0");
    ok(Math.abs(m.movingSec - 495) <= 10, `movingSec ≈ 495 (${m.movingSec})`);
    ok(m.estWattsClimb === null, "llano: sin watts estimados (solo se estima en subida >4%)");
  }

  // Track en subida 6% a 15 km/h
  const subida: [number, number, number, number][] = [];
  let alt = 800;
  let latS = -33.45;
  for (let i = 0; i < 100; i++) {
    subida.push([latS, -70.65, alt, t0 + i * 5]);
    const d = (15 / 3.6) * 5; // 20.8 m por paso
    latS += d / 111320;
    alt += d * 0.06;
  }
  const ms = computeRideMetrics(subida);
  ok(ms !== null, "track en subida aprovechable → métricas");
  if (ms) {
    ok(ms.climbGainM > 100, `climbGainM > 100 m (${ms.climbGainM})`);
    ok(ms.climbSec > 400, `climbSec > 400 s (${ms.climbSec})`);
    ok(ms.vamMh !== null && ms.vamMh > 700 && ms.vamMh < 1100, `VAM plausible (${ms.vamMh} m/h)`);
    ok(ms.estWattsClimb !== null && ms.estWattsClimb > 80 && ms.estWattsClimb < 600, `watts estimados en subida plausible (${ms.estWattsClimb} W)`);
  }

  // Parada interior: 20 s detenido entre dos tramos de movimiento
  const conParada: [number, number, number, number][] = [];
  let latP = -33.45;
  let tp = t0;
  for (let i = 0; i < 30; i++) { conParada.push([latP, -70.65, 800, tp]); latP += 34.7 / 111320; tp += 5; }
  for (let i = 0; i < 5; i++) { conParada.push([latP, -70.65, 800, tp]); tp += 5; } // 20 s fijo
  for (let i = 0; i < 30; i++) { conParada.push([latP, -70.65, 800, tp]); latP += 34.7 / 111320; tp += 5; }
  const mp = computeRideMetrics(conParada);
  ok(mp !== null && mp.stopCount === 1, `parada interior de 20 s → stopCount 1 (${mp?.stopCount})`);

  ok(computeRideMetrics(llano.slice(0, 2)) === null, "track < 3 puntos → null");
}

// ---------- 5. Modo libre y textos ----------

console.log("\n[5] Modo libre: navegación sin parque, textos nuevos");
{
  const nav = leer("src/hooks/useNavEngine.ts");
  ok(!nav.includes("-33.43") && !nav.includes("-70.63"), "useNavEngine sin coordenadas del parque hardcodeadas");
  ok(nav.includes("nav.sinGpsOrigen"), "sin GPS se avisa (nav.sinGpsOrigen) en vez de trazar desde el parque");
  ok(t("nav.sinGpsOrigen").length > 10, "i18n: nav.sinGpsOrigen definida");
  ok(t("sens.reconectando").length > 3, "i18n: sens.reconectando definida");
  ok(t("sens.rpm").length >= 3, "i18n: sens.rpm definida");
  const sens = leer("src/lib/sensors.ts");
  ok(sens.includes("reconectarSensor") && sens.includes("puedeReconectar"), "sensors expone reconexión sin selector");
  ok(sens.includes("onCadence"), "connectWheelSpeed acepta callback de cadencia (biela CSC)");
  const panel = leer("src/components/SensorPanel.tsx");
  ok(panel.includes("REINTENTOS_MAX"), "SensorPanel reconecta solo (política de reintentos)");
}

// ---------- resultado ----------

console.log(`\nFASE 2 · seguridad-sensores: ${pass} verificaciones OK\n`);
